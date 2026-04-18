import json
import os
import hashlib
import secrets
from datetime import datetime

USERS_FILE = os.path.join(os.path.dirname(__file__), "users.json")

def load_users() -> dict:
    if not os.path.exists(USERS_FILE):
        return {}
    with open(USERS_FILE, "r") as f:
        return json.load(f)

def save_users(users: dict):
    with open(USERS_FILE, "w") as f:
        json.dump(users, f, indent=2)

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def generate_token() -> str:
    return secrets.token_hex(32)

def register_user(username: str, password: str, email: str) -> dict:
    users = load_users()
    if username in users:
        return {"success": False, "message": "Username already exists"}
    if any(u["email"] == email for u in users.values()):
        return {"success": False, "message": "Email already registered"}
    token = generate_token()
    users[username] = {
        "username": username,
        "email": email,
        "password": hash_password(password),
        "token": token,
        "created_at": datetime.now().isoformat(),
        "scores": {}
    }
    save_users(users)
    return {"success": True, "token": token, "username": username, "email": email}

def login_user(username: str, password: str) -> dict:
    users = load_users()
    if username not in users:
        return {"success": False, "message": "Username not found"}
    if users[username]["password"] != hash_password(password):
        return {"success": False, "message": "Incorrect password"}
    token = generate_token()
    users[username]["token"] = token
    save_users(users)
    return {
        "success": True,
        "token": token,
        "username": username,
        "email": users[username]["email"]
    }

def verify_token(token: str) -> str | None:
    users = load_users()
    for username, data in users.items():
        if data.get("token") == token:
            return username
    return None