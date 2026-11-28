import os
import shutil
import tempfile
from pypdf import PdfReader
from io import BytesIO
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import FAISS


def extract_text_from_file(filename: str, file_bytes: bytes) -> str:
    """Pulls plain text out of an uploaded .txt or .pdf file."""
    if filename.lower().endswith(".pdf"):
        reader = PdfReader(BytesIO(file_bytes))
        text = ""
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n\n"
        return text.strip()
    elif filename.lower().endswith(".txt"):
        try:
            return file_bytes.decode("utf-8").strip()
        except UnicodeDecodeError:
            try:
                return file_bytes.decode("latin-1").strip()
            except Exception:
                return file_bytes.decode("utf-8", errors="replace").strip()
    else:
        raise ValueError(f"Unsupported file type: {filename}. Only .txt and .pdf are allowed.")


def build_vector_store(text: str, embeddings, save_path: str = "data/faiss_index"):
    """Chunks the given text, embeds it, and saves it as the new active vector store.
    This REPLACES whatever document was previously grounded — single active document, by design.

    The index is written to a temporary folder first and then swapped in, so a reader
    never sees a half-written index (index.faiss and index.pkl from different uploads).
    Returns (number_of_chunks, vector_store).
    """
    if not text or len(text.strip()) < 50:
        raise ValueError("Extracted text is too short to build a meaningful knowledge base.")

    document = Document(page_content=text)
    splitter = RecursiveCharacterTextSplitter(chunk_size=400, chunk_overlap=50)
    chunks = splitter.split_documents([document])

    vector_store = FAISS.from_documents(chunks, embeddings)

    parent = os.path.dirname(os.path.abspath(save_path))
    os.makedirs(parent, exist_ok=True)
    tmp_dir = tempfile.mkdtemp(prefix=".faiss_tmp_", dir=parent)
    old_dir = None
    try:
        vector_store.save_local(tmp_dir)
        if os.path.exists(save_path):
            old_dir = tempfile.mkdtemp(prefix=".faiss_old_", dir=parent)
            os.rmdir(old_dir)
            os.replace(save_path, old_dir)
        os.replace(tmp_dir, save_path)
    except Exception:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        if old_dir and os.path.exists(old_dir) and not os.path.exists(save_path):
            os.replace(old_dir, save_path)
        raise
    if old_dir:
        shutil.rmtree(old_dir, ignore_errors=True)

    return len(chunks), vector_store
