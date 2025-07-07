#!/usr/bin/env python3
"""
Fenst4r Rooms CLI
!ВНИМАНИЕ! Пароли сохраняются в НЕЗАШИФРОВАННОМ виде. НЕ ИСПОЛЬЗУЙТЕ СВОИ ОСНОВНЫЕ ПАРОЛИ — Fenst4r

Команды:
  fencli register ROOM
  fencli login ROOM
  fencli list
  fencli upload FILE
  fencli download FILE
  fencli share FILE
  fencli logout
  fencli create_shared_link FILE
  fencli get_shared_link NICK
"""

import sys, os, json, base64, getpass, requests, pathlib, textwrap

API = "https://fenst4r.life/.netlify/functions/rooms"
session_file = pathlib.Path.home() / ".fencli_session"

def save_session(room, password):
    session_file.write_text(json.dumps({"room": room, "password": password}))

def load_session():
    if session_file.exists():
        try:
            return json.loads(session_file.read_text())
        except Exception:
            session_file.unlink(missing_ok=True)
    return None

def clear_session():
    session_file.unlink(missing_ok=True)

def api(action, **payload):
    payload["action"] = action
    r = requests.post(API, json=payload, timeout=30)
    if r.status_code == 302:
        return r.headers["Location"]
    if r.headers.get("content-type", "").startswith("application/json"):
        return r.status_code, r.json()
    return r.status_code, {"error": r.text.strip() or r.reason}

def print_json(data):
    print(json.dumps(data, ensure_ascii=False, indent=2))

def cmd_register(room):
    password = getpass.getpass("Новый пароль: ")
    status, res = api("register", room=room, password=password)
    if status == 200:
        save_session(room, password)
        print("✅ Комната создана и сохранена в сессии")
    else:
        print("❌", res.get("error"))

def cmd_login(room):
    password = getpass.getpass("Пароль: ")
    status, res = api("login", room=room, password=password)
    if status == 200:
        save_session(room, password)
        print("✅ Вход выполнен")
    else:
        print("❌", res.get("error"))

def cmd_list():
    sess = load_session()
    if not sess:
        print("Сначала выполните login / register"); return
    status, res = api("list", room=sess["room"])
    if status == 200:
        if not res["files"]:
            print("Пусто")
        else:
            for f in res["files"]:
                print(f["name"])
    else:
        print("❌", res.get("error"))

def cmd_upload(filepath):
    path = pathlib.Path(filepath)
    if not path.exists():
        print("Файл не найден"); return
    sess = load_session()
    if not sess:
        print("Сначала выполните login / register"); return
    b64 = base64.b64encode(path.read_bytes()).decode()
    status, res = api("upload", room=sess["room"], fileName=path.name, base64=b64)
    print("✅ Загружено" if status == 200 else "❌ " + res.get("error",""))

def cmd_download(filename):
    sess = load_session()
    if not sess:
        print("Сначала login"); return
    url = api("download", room=sess["room"], fileName=filename)
    if isinstance(url, str) and url.startswith("http"):
        out = pathlib.Path.cwd() / filename
        data = requests.get(url, timeout=60).content
        out.write_bytes(data)
        print("✅ Скачано в", out)
    else:
        print("❌ Не удалось скачать")

def cmd_share(filename):
    sess = load_session()
    if not sess:
        print("login сначала"); return
    print(f"https://raw.githubusercontent.com/DdejjCAT/fenst4r-life-rooms/main/rooms/{sess['room']}/{filename}")

def cmd_logout():
    clear_session()
    print("Сессия удалена")

def cmd_create_shared_link(filename):
    sess = load_session()
    if not sess:
        print("Сначала выполните login / register")
        return
    status, res = api("create_shared_link", room=sess["room"], fileName=filename)
    if status == 200:
        print("✅ Shared ссылка создана:")
        print(res["url"])
    else:
        print("❌", res.get("error"))

def cmd_get_shared_link(nick):
    status, res = api("get_shared_link", nick=nick)
    if status == 200:
        print("✅ Shared ссылка содержит:")
        print_json(res)
    else:
        print("❌", res.get("error"))

def main():
    if len(sys.argv) < 2:
        print(textwrap.dedent(__doc__))
        return
    cmd = sys.argv[1]
    if cmd == "register" and len(sys.argv) >= 3: cmd_register(sys.argv[2])
    elif cmd == "login"   and len(sys.argv) >= 3: cmd_login(sys.argv[2])
    elif cmd == "list":      cmd_list()
    elif cmd == "upload" and len(sys.argv) >= 3: cmd_upload(sys.argv[2])
    elif cmd == "download" and len(sys.argv) >= 3: cmd_download(sys.argv[2])
    elif cmd == "share" and len(sys.argv) >= 3:    cmd_share(sys.argv[2])
    elif cmd == "logout":    cmd_logout()
    elif cmd == "create_shared_link" and len(sys.argv) >= 3: cmd_create_shared_link(sys.argv[2])
    elif cmd == "get_shared_link" and len(sys.argv) >= 3: cmd_get_shared_link(sys.argv[2])
    else: print(textwrap.dedent(__doc__))

if __name__ == "__main__":
    main()
