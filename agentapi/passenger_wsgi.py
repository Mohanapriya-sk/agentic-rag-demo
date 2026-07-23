from a2wsgi import ASGIMiddleware
import sys, os

# Ensure the working directory is correct
sys.path.insert(0, os.path.dirname(__file__))

from main import app  # since main.py is in same directory

application = ASGIMiddleware(app)
