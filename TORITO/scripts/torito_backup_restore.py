#!/usr/bin/env python3
"""Backup local integral de Firestore (todas las colecciones/subcolecciones) y Firebase Storage.

Requiere Google Cloud CLI autenticado (gcloud auth login) y permisos de lectura/escritura
sobre Firestore y el bucket. No usa Firestore managed export ni requiere habilitar billing.
Las lecturas de Firestore y el tráfico de Storage pueden generar cargos normales del servicio.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import base64

PROJECT_DEFAULT = "torito-56078"
DATABASE = "(default)"
API_ROOT = "https://firestore.googleapis.com/v1/projects/{}/databases/{}/documents"
FIREBASE_API = "https://firebase.googleapis.com/v1beta1/projects/{}/defaultStorageBucket"


class BackupError(RuntimeError):
    pass


class Gcloud:
    def __init__(self) -> None:
        self._token = ""
        self._token_time = 0.0

    def run(self, args: list[str], *, capture: bool = True) -> str:
        cmd = ["gcloud", *args]
        try:
            result = subprocess.run(
                cmd, check=True, text=True, encoding="utf-8",
                stdout=subprocess.PIPE if capture else None,
                stderr=subprocess.PIPE
            )
        except FileNotFoundError as exc:
            raise BackupError("No se encontró gcloud. Instalá Google Cloud CLI y abrí una nueva PowerShell.") from exc
        except subprocess.CalledProcessError as exc:
            detail = (exc.stderr or exc.stdout or str(exc)).strip()
            raise BackupError(f"Falló gcloud {' '.join(args)}: {detail}") from exc
        return result.stdout.strip() if capture else ""

    def token(self) -> str:
        if not self._token or time.time() - self._token_time > 2400:
            self._token = self.run(["auth", "print-access-token"])
            self._token_time = time.time()
        return self._token


class FirestoreREST:
    def __init__(self, project: str, gcloud: Gcloud) -> None:
        self.project = project
        self.emulator_host = os.environ.get("FIRESTORE_EMULATOR_HOST", "").strip()
        self.emulator = bool(self.emulator_host)
        if self.emulator:
            self.root = f"http://{self.emulator_host}/v1/projects/{project}/databases/(default)/documents"
        else:
            self.root = API_ROOT.format(project, quote(DATABASE, safe="()"))
        self.gcloud = gcloud
        self.read_time = ""

    def establish_snapshot(self) -> str:
        responses = self.request_stream(self.root + ":runQuery", {
            "structuredQuery": {"from": [{"collectionId": "usuarios"}], "limit": 1}
        })
        self.read_time = next((item.get("readTime", "") for item in responses if item.get("readTime")), "")
        if not self.read_time:
            raise BackupError("Firestore no devolvió readTime; se cancela para evitar un respaldo sin snapshot consistente.")
        return self.read_time

    def request_stream(self, url: str, body: dict) -> list[dict]:
        payload = json.dumps(body).encode("utf-8")
        req = Request(url, data=payload, method="POST")
        if not self.emulator:
            req.add_header("Authorization", "Bearer " + self.gcloud.token())
        req.add_header("Content-Type", "application/json")
        try:
            with urlopen(req, timeout=120) as response:
                raw = response.read().decode("utf-8")
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            raise BackupError(f"Firestore API respondió HTTP {exc.code}: {detail[:1500]}") from exc
        except (URLError, TimeoutError) as exc:
            raise BackupError(f"No se pudo conectar con Firestore: {exc}") from exc
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, list) else [parsed]
        except json.JSONDecodeError:
            return [json.loads(line) for line in raw.splitlines() if line.strip()]

    def request(self, url: str, body: dict | None = None) -> dict:
        payload = None if body is None else json.dumps(body).encode("utf-8")
        req = Request(url, data=payload, method="GET" if body is None else "POST")
        if self.emulator:
            req.add_header("Authorization", "Bearer owner")
        else:
            req.add_header("Authorization", "Bearer " + self.gcloud.token())
        if payload is not None:
            req.add_header("Content-Type", "application/json")
        try:
            with urlopen(req, timeout=120) as response:
                raw = response.read()
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            raise BackupError(f"Firestore API respondió HTTP {exc.code}: {detail[:1500]}") from exc
        except (URLError, TimeoutError) as exc:
            raise BackupError(f"No se pudo conectar con Firestore: {exc}") from exc
        return json.loads(raw) if raw else {}

    def list_collection_ids(self, parent: str) -> list[str]:
        found: list[str] = []
        token = ""
        while True:
            body: dict = {"pageSize": 1000}
            if self.read_time:
                body["readTime"] = self.read_time
            if token:
                body["pageToken"] = token
            data = self.request(parent + ":listCollectionIds", body)
            found.extend(data.get("collectionIds", []))
            token = data.get("nextPageToken", "")
            if not token:
                return found

    def list_documents(self, collection_path: str):
        token = ""
        url_path = quote(collection_path, safe="/")
        while True:
            separator = "&" if "?" in self.root else "?"
            url = f"{self.root}/{url_path}?pageSize=1000&showMissing=true"
            if self.read_time:
                url += "&readTime=" + quote(self.read_time, safe="")
            if token:
                url += "&pageToken=" + quote(token, safe="")
            data = self.request(url)
            for document in data.get("documents", []):
                yield document
            token = data.get("nextPageToken", "")
            if not token:
                return

    def walk(self):
        root_parent = self.root
        stack: list[tuple[str, str]] = [(root_parent, "")]
        visited: set[str] = set()
        while stack:
            parent_name, parent_path = stack.pop()
            for collection_id in self.list_collection_ids(parent_name):
                collection_path = f"{parent_path}/{collection_id}".strip("/")
                if collection_path in visited:
                    continue
                visited.add(collection_path)
                for document in self.list_documents(collection_path):
                    document_exists = bool(document.get("createTime") or document.get("updateTime") or "fields" in document)
                    if document_exists:
                        yield collection_path, document
                    document_name = document.get("name", "")
                    if document_name:
                        resource_prefix = f"projects/{self.project}/databases/{DATABASE}/documents/"
                        if not document_name.startswith(resource_prefix):
                            raise BackupError(f"Firestore devolvió un nombre de documento inesperado: {document_name}")
                        document_parent_url = self.root + "/" + document_name[len(resource_prefix):]
                        stack.append((document_parent_url, collection_path + "/" + document_name.rsplit("/", 1)[-1]))


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def resolve_bucket(project: str, gcloud: Gcloud, requested: str | None) -> str:
    if requested:
        return requested.removeprefix("gs://").rstrip("/")
    req = Request(FIREBASE_API.format(project))
    req.add_header("Authorization", "Bearer " + gcloud.token())
    try:
        with urlopen(req, timeout=30) as response:
            data = json.loads(response.read())
        bucket = data.get("bucket", "")
        if bucket:
            return bucket.removeprefix("gs://").rstrip("/")
    except Exception:
        pass
    raise BackupError(
        "No se pudo identificar el bucket predeterminado de Firebase. "
        "Volvé a ejecutar indicando --bucket NOMBRE_REAL_DEL_BUCKET (sin inventarlo)."
    )


def storage_inventory(bucket: str, gcloud: Gcloud) -> list[dict]:
    result: list[dict] = []
    token = ""
    while True:
        query = "?maxResults=1000&fields=items(name,size,generation,md5Hash,crc32c,contentType,cacheControl,contentDisposition,contentEncoding,contentLanguage,customTime,metadata,temporaryHold,eventBasedHold),nextPageToken"
        if token:
            query += "&pageToken=" + quote(token, safe="")
        url = f"https://storage.googleapis.com/storage/v1/b/{quote(bucket, safe='')}/o{query}"
        req = Request(url)
        req.add_header("Authorization", "Bearer " + gcloud.token())
        try:
            with urlopen(req, timeout=120) as response:
                data = json.loads(response.read())
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            raise BackupError(f"Storage API respondió HTTP {exc.code}: {detail[:1200]}") from exc
        except (URLError, TimeoutError) as exc:
            raise BackupError(f"No se pudo consultar el inventario de Storage: {exc}") from exc
        for item in data.get("items", []):
            result.append({
                "name": bucket + "/" + item["name"],
                "size": int(item.get("size", 0)),
                "generation": item.get("generation"),
                "md5Hash": item.get("md5Hash"),
                "crc32c": item.get("crc32c"),
                "contentType": item.get("contentType"),
                "cacheControl": item.get("cacheControl"),
                "contentDisposition": item.get("contentDisposition"),
                "contentEncoding": item.get("contentEncoding"),
                "contentLanguage": item.get("contentLanguage"),
                "customTime": item.get("customTime"),
                "metadata": item.get("metadata"),
                "temporaryHold": item.get("temporaryHold"),
                "eventBasedHold": item.get("eventBasedHold")
            })
        token = data.get("nextPageToken", "")
        if not token:
            break
    return sorted(result, key=lambda x: x["name"])


def file_checksums(path: Path) -> dict:
    md5 = hashlib.md5(usedforsecurity=False)
    crc = 0xFFFFFFFF
    table = []
    for value in range(256):
        current = value
        for _ in range(8):
            current = (current >> 1) ^ (0x82F63B78 if current & 1 else 0)
        table.append(current)
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            md5.update(chunk)
            for value in chunk:
                crc = table[(crc ^ value) & 0xFF] ^ (crc >> 8)
    crc_bytes = (crc ^ 0xFFFFFFFF).to_bytes(4, "big")
    return {
        "md5Hash": base64.b64encode(md5.digest()).decode("ascii"),
        "crc32c": base64.b64encode(crc_bytes).decode("ascii")
    }


def verify_storage_objects(objects_dir: Path, inventory: list[dict]) -> None:
    expected = {}
    for item in inventory:
        name = item["name"].split("/", 1)[1]
        if not item.get("md5Hash") and not item.get("crc32c"):
            raise BackupError(f"Storage no entregó checksum remoto para {name}; no se puede verificar integridad.")
        expected[name] = item
    local = {p.relative_to(objects_dir).as_posix(): p for p in objects_dir.rglob("*") if p.is_file()} if objects_dir.exists() else {}
    if set(expected) != set(local):
        missing = sorted(set(expected) - set(local))
        extra = sorted(set(local) - set(expected))
        raise BackupError(f"Storage no coincide con el inventario: faltan {len(missing)} objetos y sobran {len(extra)}.")
    for name, item in expected.items():
        path = local[name]
        if path.stat().st_size != int(item["size"]):
            raise BackupError(f"Tamaño incorrecto en la copia local de Storage: {name}")
        sums = file_checksums(path)
        if item.get("md5Hash") and sums["md5Hash"] != item["md5Hash"]:
            raise BackupError(f"MD5 incorrecto en la copia local de Storage: {name}")
        if item.get("crc32c") and sums["crc32c"] != item["crc32c"]:
            raise BackupError(f"CRC32C incorrecto en la copia local de Storage: {name}")


def restore_storage_metadata(bucket: str, gcloud: Gcloud, inventory: list[dict]) -> None:
    current = {item["name"].split("/", 1)[1]: item for item in storage_inventory(bucket, gcloud)}
    fields = [
        "contentType", "cacheControl", "contentDisposition", "contentEncoding",
        "contentLanguage", "customTime", "metadata", "temporaryHold", "eventBasedHold"
    ]
    for original in inventory:
        object_name = original["name"].split("/", 1)[1]
        live = current.get(object_name)
        if not live or not live.get("generation"):
            raise BackupError(f"No se pudo localizar el objeto restaurado para reponer sus metadatos: {object_name}")
        body = {field: original.get(field) for field in fields}
        url = (
            f"https://storage.googleapis.com/storage/v1/b/{quote(bucket, safe='')}/o/"
            f"{quote(object_name, safe='')}?ifGenerationMatch={quote(str(live['generation']), safe='')}"
        )
        req = Request(url, data=json.dumps(body).encode("utf-8"), method="PATCH")
        req.add_header("Authorization", "Bearer " + gcloud.token())
        req.add_header("Content-Type", "application/json")
        try:
            with urlopen(req, timeout=120) as response:
                response.read()
        except HTTPError as exc:
            detail = exc.read().decode("utf-8", "replace")
            raise BackupError(f"No se pudieron restaurar metadatos de Storage para {object_name}: HTTP {exc.code} {detail[:900]}") from exc
    restored = {item["name"].split("/", 1)[1]: item for item in storage_inventory(bucket, gcloud)}
    for original in inventory:
        object_name = original["name"].split("/", 1)[1]
        live = restored.get(object_name, {})
        if any(live.get(field) != original.get(field) for field in fields):
            raise BackupError(f"Los metadatos de Storage no coinciden tras la restauración: {object_name}")


def do_backup(args) -> None:
    gcloud = Gcloud()
    project = args.project
    bucket = resolve_bucket(project, gcloud, args.bucket)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    destination = Path(args.output).expanduser().resolve() / f"TORITO-backup-{stamp}"
    if destination.exists():
        raise BackupError(f"La carpeta ya existe: {destination}")
    (destination / "firestore").mkdir(parents=True)
    (destination / "storage").mkdir(parents=True)
    print(f"Proyecto: {project} · bucket: gs://{bucket}")
    print(f"Destino local: {destination}")
    fs = FirestoreREST(project, gcloud)
    snapshot_time = fs.establish_snapshot()
    print(f"Firestore snapshot: {snapshot_time}")
    docs_path = destination / "firestore" / "documents.jsonl"
    collection_counts: dict[str, int] = {}
    total = 0
    with docs_path.open("w", encoding="utf-8", newline="\n") as stream:
        for collection_path, document in fs.walk():
            stream.write(json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n")
            collection_counts[collection_path] = collection_counts.get(collection_path, 0) + 1
            total += 1
            if total % 250 == 0:
                print(f"Firestore: {total} documentos leídos…")
    if total == 0:
        raise BackupError("Firestore devolvió cero documentos; se cancela para evitar certificar un respaldo vacío.")
    print(f"Firestore: {total} documentos en {len(collection_counts)} colecciones/subcolecciones.")
    inventory = storage_inventory(bucket, gcloud)
    inventory_path = destination / "storage" / "inventory.json"
    inventory_path.write_text(json.dumps(inventory, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Storage: {len(inventory)} objetos inventariados. Descargando…")
    local_objects = destination / "storage" / "objects"
    local_objects.mkdir(parents=True, exist_ok=True)
    gcloud.run(["storage", "rsync", "--recursive", f"gs://{bucket}", str(local_objects)], capture=True)
    local_files = {p.relative_to(local_objects).as_posix(): p.stat().st_size
                   for p in local_objects.rglob("*") if p.is_file()} if local_objects.exists() else {}
    verify_storage_objects(local_objects, inventory)
    inventory_after_copy = storage_inventory(bucket, gcloud)
    if inventory_after_copy != inventory:
        raise BackupError("Storage cambió durante la copia. No se certificó el respaldo; detené las cargas y repetí.")
    firestore_hash = sha256_file(docs_path)
    inventory_hash = sha256_file(inventory_path)
    manifest = {
        "type": "torito_full_backup_verified",
        "project": project,
        "database": DATABASE,
        "bucket": bucket,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "firestore": {
            "documents": total, "collectionsAndSubcollections": len(collection_counts),
            "readTime": snapshot_time, "counts": collection_counts, "file": "firestore/documents.jsonl",
            "sha256": firestore_hash
        },
        "storage": {
            "objects": len(inventory), "totalBytes": sum(x["size"] for x in inventory),
            "inventory": "storage/inventory.json", "inventorySha256": inventory_hash,
            "localObjectsDirectory": "storage/objects"
        },
        "restoreMode": "overlay_without_deleting_newer_documents_or_objects",
        "verification": {
            "firestoreFileHashCalculated": True,
            "storageObjectNamesAndSizesMatched": True,
            "storageObjectChecksumsMatched": True,
            "managedExportUsed": False
        }
    }
    manifest_path = destination / "backup-verification.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    load_and_verify(destination, project)
    print("\nRESPALDO VERIFICADO")
    print(f"Firestore: {total} documentos · {len(collection_counts)} colecciones/subcolecciones")
    print(f"Storage: {len(inventory)} objetos · {manifest['storage']['totalBytes']} bytes")
    print(f"Manifiesto: {manifest_path}")
    print("Guardá la carpeta completa en dos ubicaciones físicas distintas antes de migrar.")


def load_and_verify(folder: Path, project: str | None = None) -> tuple[dict, Path]:
    manifest_path = folder / "backup-verification.json"
    if not manifest_path.is_file():
        raise BackupError("Falta backup-verification.json.")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("type") != "torito_full_backup_verified":
        raise BackupError("El manifiesto no corresponde a un respaldo integral verificado de TORITO.")
    verification = manifest.get("verification", {})
    if verification.get("firestoreFileHashCalculated") is not True or verification.get("storageObjectNamesAndSizesMatched") is not True or verification.get("storageObjectChecksumsMatched") is not True:
        raise BackupError("El manifiesto no certifica hashes e integridad completa de Firestore y Storage.")
    if not manifest.get("firestore", {}).get("readTime"):
        raise BackupError("El manifiesto no contiene una instantánea consistente de Firestore.")
    if project and manifest.get("project") != project:
        raise BackupError(f"El respaldo pertenece a {manifest.get('project')}, no a {project}.")
    docs = folder / manifest["firestore"]["file"]
    inventory = folder / manifest["storage"]["inventory"]
    if not docs.is_file() or sha256_file(docs) != manifest["firestore"]["sha256"]:
        raise BackupError("El archivo de Firestore falta o no coincide con su SHA-256.")
    if not inventory.is_file() or sha256_file(inventory) != manifest["storage"]["inventorySha256"]:
        raise BackupError("El inventario de Storage falta o no coincide con su SHA-256.")
    objects_dir = folder / manifest["storage"]["localObjectsDirectory"]
    inventory_items = json.loads(inventory.read_text(encoding="utf-8"))
    verify_storage_objects(objects_dir, inventory_items)
    if len(inventory_items) != int(manifest["storage"]["objects"]) or sum(int(x["size"]) for x in inventory_items) != int(manifest["storage"]["totalBytes"]):
        raise BackupError("La cantidad o el tamaño total de Storage no coincide con el manifiesto.")
    counts: dict[str, int] = {}
    count = 0
    prefix = f"projects/{manifest['project']}/databases/{DATABASE}/documents/"
    with docs.open("r", encoding="utf-8") as stream:
        for line in stream:
            if not line.strip():
                continue
            document = json.loads(line)
            name = document.get("name", "")
            if not name.startswith(prefix):
                raise BackupError("El volcado contiene un documento de otro proyecto/base.")
            parts = name[len(prefix):].split("/")
            if len(parts) < 2 or len(parts) % 2 != 0:
                raise BackupError(f"Ruta de documento Firestore inválida: {name}")
            collection_path = "/".join(parts[:-1])
            counts[collection_path] = counts.get(collection_path, 0) + 1
            count += 1
    if count != int(manifest["firestore"]["documents"]):
        raise BackupError("La cantidad de documentos no coincide con el manifiesto.")
    if counts != manifest["firestore"].get("counts", {}):
        raise BackupError("El inventario de colecciones/subcolecciones no coincide con el manifiesto.")
    if len(counts) != int(manifest["firestore"]["collectionsAndSubcollections"]):
        raise BackupError("La cantidad de colecciones/subcolecciones no coincide con el manifiesto.")
    return manifest, docs


def do_verify(args) -> None:
    manifest, _ = load_and_verify(Path(args.backup).expanduser().resolve(), args.project)
    print("VERIFICACIÓN LOCAL CORRECTA")
    print(f"Proyecto: {manifest['project']}")
    print(f"Firestore: {manifest['firestore']['documents']} documentos")
    print(f"Storage: {manifest['storage']['objects']} objetos")
    print("Los archivos y sus inventarios coinciden con los hashes del manifiesto.")


def do_restore(args) -> None:
    folder = Path(args.backup).expanduser().resolve()
    manifest, docs_path = load_and_verify(folder, args.project)
    print(f"Destino: {manifest['project']} · bucket gs://{manifest['bucket']}")
    print(f"Se restaurarán/reescribirán {manifest['firestore']['documents']} documentos y "
          f"{manifest['storage']['objects']} objetos.")
    print("La restauración NO elimina documentos ni objetos creados después del respaldo.")
    if not args.confirm_restore:
        print("Simulación solamente. Para ejecutar, agregá --confirm-restore.")
        return
    phrase = input(f"Escribí RESTAURAR {manifest['project']} para confirmar: ").strip()
    if phrase != f"RESTAURAR {manifest['project']}":
        raise BackupError("Confirmación incorrecta; no se modificó nada.")
    gcloud = Gcloud()
    fs = FirestoreREST(args.project, gcloud)
    batch: list[dict] = []
    restored = 0
    with docs_path.open("r", encoding="utf-8") as stream:
        for line in stream:
            document = json.loads(line)
            batch.append({"update": {"name": document["name"], "fields": document.get("fields", {})}})
            if len(batch) >= 200:
                fs.request(fs.root + ":commit", {"writes": batch})
                restored += len(batch)
                batch.clear()
                print(f"Firestore restaurado: {restored}…")
    if batch:
        fs.request(fs.root + ":commit", {"writes": batch})
        restored += len(batch)
    print(f"Firestore: {restored} documentos restaurados/reescritos.")
    objects_dir = folder / manifest["storage"]["localObjectsDirectory"]
    gcloud.run(["storage", "rsync", "--recursive", str(objects_dir), f"gs://{manifest['bucket']}"])
    inventory_items = json.loads((folder / manifest["storage"]["inventory"]).read_text(encoding="utf-8"))
    restore_storage_metadata(manifest["bucket"], gcloud, inventory_items)
    print("Storage: archivos y metadatos restaurados (sin borrar objetos adicionales).")
    print("Restauración finalizada. Revisá la aplicación antes de reanudar operaciones.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Respaldo/restauración local integral de TORITO.")
    parser.add_argument("--project", default=PROJECT_DEFAULT)
    sub = parser.add_subparsers(dest="command", required=True)
    backup = sub.add_parser("backup", help="Exporta Firestore completo y copia Storage al disco local.")
    backup.add_argument("--output", default=".")
    backup.add_argument("--bucket", help="Bucket real; si se omite se consulta Firebase Management API.")
    backup.set_defaults(func=do_backup)
    verify = sub.add_parser("verify", help="Verifica hashes, documentos y objetos del respaldo local.")
    verify.add_argument("--backup", required=True)
    verify.set_defaults(func=do_verify)
    restore = sub.add_parser("restore", help="Simula o ejecuta una restauración aditiva.")
    restore.add_argument("--backup", required=True)
    restore.add_argument("--confirm-restore", action="store_true")
    restore.set_defaults(func=do_restore)
    args = parser.parse_args()
    try:
        args.func(args)
        return 0
    except (BackupError, OSError, ValueError, KeyError, json.JSONDecodeError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
