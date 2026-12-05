"""Returns blueprint.

Reserved for the returns API (see the `returns` / `return_items` tables).
"""
from flask import Blueprint

bp = Blueprint("returns", __name__)
