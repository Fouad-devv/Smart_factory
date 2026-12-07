"""Local Expo transport substitute for integration tests. No external network calls."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer

messages = []

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        messages.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(b'{"data":{"status":"ok","id":"local-ticket"}}')

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(messages).encode())

HTTPServer(('0.0.0.0', 9000), Handler).serve_forever()

