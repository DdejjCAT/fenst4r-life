#!/usr/bin/env python3
import sys, requests, getpass

API = "https://fenst4r.life/api/rooms"

def login():
    room = input("Room: ")
    password = getpass.getpass("Password: ")
    r = requests.get(API, params={"room": room, "password": password, "action": "login"})
    if r.ok:
        print("✅ Logged in to", room)
    else:
        print("❌", r.json().get("error"))

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: fenst4r login")
        sys.exit(1)

    cmd = sys.argv[1]
    if cmd == "login":
        login()
    else:
        print("Unknown command:", cmd)
