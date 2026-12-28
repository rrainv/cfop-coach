"""No test may touch a real database: whatever a test file forgets, everything goes to a folder of its own."""
import os
import tempfile

os.environ["CFOP_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
os.environ.setdefault("CFOP_NO_RANDSTATE", "1")
