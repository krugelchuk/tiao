import hashlib
import hmac
import secrets

# Параметры совпадают с Node-версией (scrypt N=16384, r=8, p=1, 64 байта),
# поэтому пароли уже существующих аккаунтов проверяются без сброса.
SCRYPT = {"n": 16384, "r": 8, "p": 1, "dklen": 64}
DUMMY_PASSWORD = "none:" + "0" * 128


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_hex(32)


def _scrypt(value: str, salt: str) -> bytes:
    return hashlib.scrypt(value.encode("utf-8"), salt=salt.encode("utf-8"), **SCRYPT)


def password_hash(value: str) -> str:
    salt = secrets.token_hex(16)
    return f"{salt}:{_scrypt(value, salt).hex()}"


def password_matches(value: str, stored: str | None) -> bool:
    salt, _, expected = (stored or DUMMY_PASSWORD).partition(":")
    actual = _scrypt(value, salt)
    try:
        expected_bytes = bytes.fromhex(expected)
    except ValueError:
        return False
    return hmac.compare_digest(actual, expected_bytes)


def public_user(row: dict | None) -> dict | None:
    """Профиль для клиента: без пароля и внутренних полей, с балансом в токенах."""
    if row is None:
        return None
    user = {
        k: v for k, v in row.items() if k not in ("password", "balance", "createdAt")
    }
    user["tokensBalance"] = row["balance"]
    user["referralCode"] = f"TIAO-{row['id'][:8]}"
    return user
