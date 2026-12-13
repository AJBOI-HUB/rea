"""Optional bounded probe origin. Run behind an HTTPS proxy in production."""
import argparse
import os
import ssl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit


class Handler(BaseHTTPRequestHandler):
    timeout = 12

    def log_message(self, *args):
        # Do not persist client IP addresses.
        pass

    def reply(self, status, size):
        self.send_response(status)
        self.send_header('Content-Type', 'application/octet-stream')
        self.send_header('Cache-Control', 'no-store, no-transform')
        self.send_header('Content-Length', str(size))
        self.end_headers()

    def do_GET(self):
        url = urlsplit(self.path)
        try:
            size = int(parse_qs(url.query)['bytes'][0])
        except (KeyError, ValueError):
            size = -1
        if url.path != '/__down' or not 1 <= size <= 4_000_000:
            return self.reply(400, 0)
        self.reply(200, size)
        while size:
            chunk = min(65536, size)
            self.wfile.write(os.urandom(chunk))
            size -= chunk

    def do_POST(self):
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            size = 0
        if self.path != '/__up' or not 1 <= size <= 1_000_000 or 'Transfer-Encoding' in self.headers:
            return self.reply(400, 0)
        while size:
            part = self.rfile.read(min(65536, size))
            if not part:
                return self.reply(400, 0)
            size -= len(part)
        self.reply(204, 0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8443)
    parser.add_argument('--tls', nargs=2, metavar=('CERT', 'KEY'))
    args = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        if args.tls:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(*args.tls)
            server.socket = context.wrap_socket(server.socket, server_side=True)
        print(server.server_address[1], flush=True)
        server.serve_forever()
