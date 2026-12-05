"""Admin blueprint.

Reserved for the admin API (admins, categories, delivery methods, ...).
"""
from flask import Blueprint

bp = Blueprint("admin", __name__)
