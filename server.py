#!/usr/bin/env python3
"""MarkerNote local server.

Serves index.html and saves each video's project into a folder named after the
video, inside the "output" folder next to this file. No third-party packages
required.

Run:  python3 server.py
Then: http://localhost:8080
"""

import json
import os
import re
import shutil
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
OUTPUT_DIR = os.path.join(ROOT, "output")
MAX_BODY = 25 * 1024 * 1024


def safe_folder_name(value, fallback="project"):
    name = str(value or "")
    name = re.sub(r"\.[^.]+$", "", name)
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", name)
    name = re.sub(r"\s+", " ", name).strip().strip(". ")
    name = name[:120].strip().strip(". ")
    return name or fallback


def project_file(folder):
    return os.path.join(OUTPUT_DIR, folder, "project.json")


def read_project(folder):
    try:
        with open(project_file(folder), "r", encoding="utf-8") as handle:
            data = json.load(handle)
        if isinstance(data, dict):
            data["folder"] = folder
            return data
    except (OSError, ValueError, TypeError):
        pass
    return None


def ensure_output_dir():
    os.makedirs(OUTPUT_DIR, exist_ok=True)


def list_projects():
    projects = []
    ensure_output_dir()
    try:
        entries = sorted(os.listdir(OUTPUT_DIR))
    except OSError:
        return projects
    for entry in entries:
        path = os.path.join(OUTPUT_DIR, entry)
        if not os.path.isdir(path) or entry.startswith("."):
            continue
        project = read_project(entry)
        if project:
            projects.append(project)
    return projects


def migrate_legacy_folders():
    """Move project folders saved by older versions from beside index.html into output/."""
    ensure_output_dir()
    try:
        entries = sorted(os.listdir(ROOT))
    except OSError:
        return
    for entry in entries:
        if entry.startswith(".") or entry == "output":
            continue
        path = os.path.join(ROOT, entry)
        if not os.path.isdir(path) or not os.path.isfile(os.path.join(path, "project.json")):
            continue
        target = os.path.join(OUTPUT_DIR, entry)
        number = 2
        while os.path.exists(target):
            target = os.path.join(OUTPUT_DIR, "%s (%d)" % (entry, number))
            number += 1
        try:
            shutil.move(path, target)
            print("[MarkerNote] Moved project folder into output/: %s" % entry)
        except OSError as error:
            print("[MarkerNote] Could not move %s: %s" % (entry, error))


def used_folders(exclude_id=None):
    used = {}
    for project in list_projects():
        if project.get("id") != exclude_id:
            used[project.get("folder")] = project.get("id")
    return used


def choose_folder(project):
    requested = project.get("folder")
    if requested and os.path.basename(requested) == requested:
        existing = read_project(requested)
        if existing and existing.get("id") == project.get("id"):
            return requested
    base = safe_folder_name(project.get("videoName") or project.get("name"))
    used = used_folders(project.get("id"))
    folder = base
    number = 2
    while folder in used or (os.path.isdir(os.path.join(OUTPUT_DIR, folder)) and not read_project(folder)):
        folder = "%s (%d)" % (base, number)
        number += 1
    return folder


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write("[MarkerNote] " + (fmt % args) + "\n")

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json({"ok": True, "app": "MarkerNote", "root": ROOT})
        if path == "/api/projects":
            return self.send_json({"ok": True, "projects": list_projects(), "root": ROOT})
        return super().do_GET()

    def read_body(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            return None
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return None

    def do_POST(self):
        path = urlparse(self.path).path
        data = self.read_body()
        if not isinstance(data, dict):
            return self.send_json({"ok": False, "error": "Invalid request"}, 400)

        if path == "/api/projects/save":
            project = data.get("project")
            if not isinstance(project, dict) or not project.get("id"):
                return self.send_json({"ok": False, "error": "Missing project"}, 400)
            folder = choose_folder(project)
            folder_path = os.path.join(OUTPUT_DIR, folder)
            os.makedirs(folder_path, exist_ok=True)
            project["folder"] = folder
            with open(project_file(folder), "w", encoding="utf-8") as handle:
                json.dump(project, handle, ensure_ascii=False, indent=2)
            with open(os.path.join(folder_path, "markers.tsv"), "w", encoding="utf-8", newline="") as handle:
                handle.write(str(data.get("markerboxTsv") or ""))
            with open(os.path.join(folder_path, "video.txt"), "w", encoding="utf-8") as handle:
                handle.write("Video file: %s\nSize: %s bytes\nLast modified: %s\n" % (
                    project.get("videoName", ""),
                    project.get("videoSize", ""),
                    project.get("videoModified", ""),
                ))
            return self.send_json({"ok": True, "project": project, "root": ROOT})

        if path == "/api/projects/delete":
            folder = data.get("folder")
            project_id = data.get("id")
            if not folder or os.path.basename(folder) != folder:
                return self.send_json({"ok": False, "error": "Invalid folder"}, 400)
            existing = read_project(folder)
            if existing and project_id and existing.get("id") != project_id:
                return self.send_json({"ok": False, "error": "Project mismatch"}, 409)
            path_to_remove = os.path.join(OUTPUT_DIR, folder)
            if os.path.isdir(path_to_remove) and os.path.abspath(path_to_remove).startswith(os.path.abspath(OUTPUT_DIR) + os.sep):
                shutil.rmtree(path_to_remove, ignore_errors=True)
            return self.send_json({"ok": True})

        return self.send_json({"ok": False, "error": "Not found"}, 404)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", "8080"))
    migrate_legacy_folders()
    ensure_output_dir()
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print("MarkerNote serving %s at http://localhost:%d" % (ROOT, port))
    print("Projects are saved in one folder per video inside %s" % OUTPUT_DIR)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
