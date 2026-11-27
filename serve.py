"""Petit serveur local pour Bomber Game (sert correctement les modules ES6).

Usage :  python serve.py [port]      puis ouvrir http://localhost:8000
"""
import http.server
import socketserver
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows peut mal déclarer .js (text/plain) : les modules ES6 seraient refusés.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".html": "text/html",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True
with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
    print(f"Bomber Game : http://localhost:{PORT}  (Ctrl+C pour arrêter)")
    httpd.serve_forever()
