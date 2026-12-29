import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "torito_backup_restore.py"
SPEC = importlib.util.spec_from_file_location("torito_backup_restore", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class BackupVerificationTests(unittest.TestCase):
    def build_backup(self, root: Path):
        (root / "firestore").mkdir()
        (root / "storage" / "objects" / "torito-videos" / "Primera").mkdir(parents=True)
        document = {
            "name": "projects/torito-56078/databases/(default)/documents/torito_jugadoras/j1",
            "fields": {"categoria": {"stringValue": "Primera"}}
        }
        docs = root / "firestore" / "documents.jsonl"
        docs.write_text(json.dumps(document) + "\n", encoding="utf-8")
        object_file = root / "storage" / "objects" / "torito-videos" / "Primera" / "video.mp4"
        object_file.write_bytes(b"video-test")
        inventory = [{"name": "torito-56078.appspot.com/torito-videos/Primera/video.mp4", "size": 10, "md5Hash": "qy67bKDu7GO0K7Rbqrffcw==", "crc32c": None}]
        inventory_path = root / "storage" / "inventory.json"
        inventory_path.write_text(json.dumps(inventory), encoding="utf-8")
        manifest = {
            "type": "torito_full_backup_verified",
            "project": "torito-56078",
            "bucket": "torito-56078.appspot.com",
            "firestore": {
                "documents": 1, "collectionsAndSubcollections": 1,
                "counts": {"torito_jugadoras": 1},
                "readTime": "2026-12-29T00:00:00.000000Z",
                "file": "firestore/documents.jsonl",
                "sha256": MODULE.sha256_file(docs)
            },
            "storage": {
                "objects": 1, "totalBytes": 10,
                "inventory": "storage/inventory.json",
                "inventorySha256": MODULE.sha256_file(inventory_path),
                "localObjectsDirectory": "storage/objects"
            },
            "verification": {
                "firestoreFileHashCalculated": True,
                "storageObjectNamesAndSizesMatched": True,
                "storageObjectChecksumsMatched": True
            }
        }
        (root / "backup-verification.json").write_text(json.dumps(manifest), encoding="utf-8")

    def test_accepts_backup_with_matching_hashes_and_objects(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.build_backup(root)
            manifest, docs = MODULE.load_and_verify(root, "torito-56078")
            self.assertEqual(manifest["firestore"]["documents"], 1)
            self.assertTrue(docs.is_file())

    def test_rejects_changed_firestore_dump(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.build_backup(root)
            (root / "firestore" / "documents.jsonl").write_text("{}\n", encoding="utf-8")
            with self.assertRaises(MODULE.BackupError):
                MODULE.load_and_verify(root, "torito-56078")

    def test_rejects_missing_storage_object(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            self.build_backup(root)
            (root / "storage" / "objects" / "torito-videos" / "Primera" / "video.mp4").unlink()
            with self.assertRaises(MODULE.BackupError):
                MODULE.load_and_verify(root, "torito-56078")

    def test_crc32c_known_vector(self):
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "crc.txt"
            path.write_bytes(b"123456789")
            self.assertEqual(MODULE.file_checksums(path)["crc32c"], "4waSgw==")


if __name__ == "__main__":
    unittest.main()
