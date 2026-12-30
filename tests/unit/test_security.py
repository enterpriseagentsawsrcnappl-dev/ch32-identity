"""Password hashing (PBKDF2, stdlib hashlib) and password policy."""

import hashlib

import pytest

from app.config import Settings
from app.tools import IdentityError, check_password_policy, hash_password, verify_password


def test_default_pbkdf2_iterations_is_210000():
    assert Settings().pbkdf2_iterations == 210_000


def test_password_hash_uses_pbkdf2_sha256_from_stdlib():
    stored = hash_password("correct horse battery", 1_000, salt=b"\x01" * 16)
    scheme, iterations, salt_hex, digest_hex = stored.split("$")
    assert scheme == "pbkdf2_sha256"
    assert iterations == "1000"
    expected = hashlib.pbkdf2_hmac("sha256", b"correct horse battery", b"\x01" * 16, 1_000)
    assert digest_hex == expected.hex()


def test_each_user_gets_a_unique_salt_even_with_the_same_password():
    first = hash_password("same-password-1234", 1_000)
    second = hash_password("same-password-1234", 1_000)
    assert first.split("$")[2] != second.split("$")[2]
    assert first != second


def test_password_hash_verifies_only_the_right_password():
    stored = hash_password("correct horse battery", 1_000)
    assert verify_password("correct horse battery", stored)
    assert not verify_password("wrong horse battery", stored)


@pytest.mark.parametrize("stored", ["not-a-hash", "md5$1000$00$00", "pbkdf2_sha256$x$00$00", ""])
def test_malformed_or_foreign_hashes_never_verify(stored):
    assert verify_password("anything", stored) is False


def test_password_policy_rejects_short_passwords():
    with pytest.raises(IdentityError) as exc:
        check_password_policy("short")
    assert exc.value.code == "weak_password"


def test_password_policy_accepts_a_long_passphrase():
    check_password_policy("a-long-enough-passphrase")
