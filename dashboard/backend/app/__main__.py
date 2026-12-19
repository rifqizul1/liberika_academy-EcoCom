"""Start the EcoCom backend and print the URLs for this laptop and for phones on the LAN.

Usage: python -m app [--host 0.0.0.0] [--port 8000]
"""

import argparse
import socket
import sys

import uvicorn

from . import config


def lan_ips() -> list[str]:
    """IPv4 addresses other devices on the local network can use to reach this computer."""
    ips: set[str] = set()
    # Connecting a UDP socket sends no packets; it only selects the outgoing interface.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ips.add(s.getsockname()[0])
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except OSError:
        pass
    return sorted(ip for ip in ips if not ip.startswith("127."))


def banner(host: str, port: int) -> str:
    built = config.FRONTEND_DIST.is_dir()
    lines = ["", "  EcoCom backend", ""]
    lines.append(f"  ➜  Local:   http://localhost:{port}/")
    if host in ("0.0.0.0", "::"):
        ips = lan_ips()
        for ip in ips:
            lines.append(f"  ➜  Network: http://{ip}:{port}/   (open this on your phone)")
        if not ips:
            lines.append("  ➜  Network: no LAN address found (is WiFi connected?)")
    else:
        lines.append("  ➜  Network: disabled, start with --host 0.0.0.0 to allow phones")
    lines.append(f"  ➜  API docs: http://localhost:{port}/docs")
    if not built:
        lines += [
            "",
            "  Dashboard not built yet: port " + str(port) + " serves the API only.",
            "  Run `npm run build` in dashboard/frontend, or use `npm run dev` and open port 5173.",
        ]
    lines += ["", "  Phone can't connect? Same WiFi + allow the port in the firewall.", ""]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app", description="Run the EcoCom backend")
    parser.add_argument("--host", default="0.0.0.0", help="0.0.0.0 = reachable from phones on the LAN (default)")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    print(banner(args.host, args.port), flush=True)
    # aiomqtt needs add_reader/add_writer, which the Proactor loop uvicorn picks on Windows lacks.
    loop = "asyncio:SelectorEventLoop" if sys.platform == "win32" else "auto"
    uvicorn.run("app.main:app", host=args.host, port=args.port, loop=loop)


if __name__ == "__main__":
    main()
