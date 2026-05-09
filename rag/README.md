# AEGIS RAG (Retrieval-Augmented Generation) Module

This folder contains a professional-grade RAG implementation designed to provide the AEGIS AI Fraud Analyst with real-time access to regulatory standards, internal policies, and historical fraud patterns.

## Architecture
- **Vector Database**: [ChromaDB](https://www.trychroma.com/) for high-performance persistent vector storage.
- **Orchestration**: [LangChain](https://www.langchain.com/) for document loading, splitting, and retrieval pipelines.
- **Embeddings**: `sentence-transformers/all-MiniLM-L6-v2` (Local HuggingFace model) for high-quality semantic understanding.
- **Grounding**: Used by the Groq-powered AI analyst in the backend to ensure reports align with company policy.

## Directory Structure
- `knowledge_base/`: Place markdown (`.md`) or text (`.txt`) files here to be indexed.
- `chroma_db/`: Local persistent storage for vector embeddings (managed by Chroma).
- `rag_engine.py`: The core RAG pipeline implementation.
- `rag_cli.py`: A command-line interface for managing and testing the RAG system.

## Usage

### In the Backend
The `rag_engine` is used as a singleton in `backend/main.py`. It automatically queries the knowledge base during transaction analysis.

### Using the CLI
You can interact with the RAG system directly from the terminal:

**1. Query the knowledge base:**
```bash
python rag/rag_cli.py query "mule account detection"
```

**2. Reindex the files (if you added new documents):**
```bash
python rag/rag_cli.py reindex
```

**3. Check system status:**
```bash
python rag/rag_cli.py info
```

## Professional Features
- **Recursive Character Splitting**: Smarter chunking that preserves context by breaking at natural paragraph/sentence boundaries.
- **Metadata Tracking**: Every retrieved chunk tracks its source file, allowing the AI to cite its sources.
- **Persistence**: Vector data is stored on disk, so indexing only happens when files change.
- **Logging**: Integrated logging for monitoring indexing and retrieval performance.
