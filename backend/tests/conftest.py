import os
import sys

# main.py uses paths relative to the backend folder (data/images, data/faiss_index),
# so run the tests from there and make it importable.
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(BACKEND_DIR)
sys.path.insert(0, BACKEND_DIR)
