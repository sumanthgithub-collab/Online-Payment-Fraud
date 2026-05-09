import os
import logging
from typing import List, Optional

# LangChain imports for a professional pipeline
from langchain_community.vectorstores import Chroma
from langchain_community.document_loaders import TextLoader, DirectoryLoader
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document

# Setup Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("RAG-Engine")

# Configuration
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CHROMA_DATA_PATH = os.path.join(BASE_DIR, "chroma_db")
DOCS_PATH = os.path.join(BASE_DIR, "knowledge_base")

class RAGEngine:
    """
    A professional RAG Engine using LangChain and ChromaDB.
    Handles document ingestion, persistent vector storage, and semantic retrieval.
    """
    def __init__(self, persist_directory: str = CHROMA_DATA_PATH):
        self.persist_directory = persist_directory
        
        # 1. Initialize Embeddings (HuggingFace MiniLM is fast and high quality)
        logger.info("Initializing HuggingFace Embeddings...")
        self.embeddings = HuggingFaceEmbeddings(
            model_name="sentence-transformers/all-MiniLM-L6-v2"
        )
        
        # 2. Initialize Vector Store
        self.vector_store = Chroma(
            persist_directory=self.persist_directory,
            embedding_function=self.embeddings,
            collection_name="fraud_intelligence"
        )
        
        # 3. Auto-index if empty
        if self._is_empty():
            logger.info("Vector store is empty. Starting initial indexing...")
            self.reindex()

    def _is_empty(self) -> bool:
        """Check if the vector store has any documents."""
        try:
            return self.vector_store._collection.count() == 0
        except Exception:
            return True

    def reindex(self):
        """Perform a full reindexing of the knowledge base."""
        logger.info(f"Loading documents from {DOCS_PATH}...")
        
        if not os.path.exists(DOCS_PATH):
            os.makedirs(DOCS_PATH, exist_ok=True)
            logger.warning(f"Knowledge base directory was missing. Created at {DOCS_PATH}")
            return

        # Load all markdown and text files
        loader = DirectoryLoader(DOCS_PATH, glob="**/*.md", loader_cls=TextLoader)
        raw_documents = loader.load()
        
        if not raw_documents:
            logger.warning("No documents found in knowledge base.")
            return

        # Professional Text Splitting
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=800,
            chunk_overlap=100,
            separators=["\n\n", "\n", " ", ""]
        )
        
        chunks = text_splitter.split_documents(raw_documents)
        logger.info(f"Split {len(raw_documents)} documents into {len(chunks)} chunks.")

        # Update Vector Store
        self.vector_store.add_documents(chunks)
        logger.info("Indexing complete.")

    def query(self, text: str, k: int = 3) -> str:
        """
        Search for relevant documents based on semantic similarity.
        Returns a formatted string of context.
        """
        if not text:
            return ""
            
        logger.info(f"Querying RAG for: '{text}'")
        
        # Perform Similarity Search
        results = self.vector_store.similarity_search(text, k=k)
        
        # Format results with source metadata
        context_parts = []
        for doc in results:
            source = os.path.basename(doc.metadata.get('source', 'unknown'))
            context_parts.append(f"--- Context from {source} ---\n{doc.page_content}")
            
        return "\n\n".join(context_parts)

    def clear(self):
        """Clear the vector store."""
        logger.info("Clearing vector store...")
        self.vector_store.delete_collection()
        self.vector_store = Chroma(
            persist_directory=self.persist_directory,
            embedding_function=self.embeddings,
            collection_name="fraud_intelligence"
        )

# Singleton instance for the application
try:
    rag_engine = RAGEngine()
except Exception as e:
    logger.error(f"Failed to initialize RAG Engine: {e}")
    rag_engine = None
