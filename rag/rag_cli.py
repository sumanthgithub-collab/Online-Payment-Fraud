import argparse
import sys
import os

# Add parent directory to path to allow imports
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from rag.rag_engine import rag_engine

def main():
    parser = argparse.ArgumentParser(description="AEGIS AI - RAG Intelligence CLI")
    subparsers = parser.add_subparsers(dest="command", help="Available commands")

    # Query command
    query_parser = subparsers.add_parser("query", help="Query the RAG knowledge base")
    query_parser.add_argument("text", type=str, help="The search query")
    query_parser.add_argument("--k", type=int, default=3, help="Number of results to retrieve")

    # Reindex command
    subparsers.add_parser("reindex", help="Reindex the knowledge base folder")

    # Clear command
    subparsers.add_parser("clear", help="Clear the vector database")

    # Info command
    subparsers.add_parser("info", help="Show RAG system information")

    args = parser.parse_args()

    if args.command == "query":
        print(f"\n[QUERYING RAG] '{args.text}'...")
        context = rag_engine.query(args.text, k=args.k)
        if context:
            print("\n" + "="*50)
            print("RETRIEVED CONTEXT:")
            print("="*50)
            print(context)
            print("="*50 + "\n")
        else:
            print("No relevant context found.")

    elif args.command == "reindex":
        print("[REINDEXING] Updating vector store from files...")
        rag_engine.reindex()
        print("Done.")

    elif args.command == "clear":
        confirm = input("Are you sure you want to clear the entire vector DB? (y/N): ")
        if confirm.lower() == 'y':
            rag_engine.clear()
            print("Vector store cleared.")
        else:
            print("Aborted.")

    elif args.command == "info":
        print("\n" + "="*30)
        print("AEGIS RAG SYSTEM INFO")
        print("="*30)
        print(f"Vector Store: ChromaDB")
        print(f"Embeddings: HuggingFace (all-MiniLM-L6-v2)")
        print(f"Knowledge Base: {os.path.join(os.path.dirname(__file__), 'knowledge_base')}")
        print(f"Storage Path: {os.path.join(os.path.dirname(__file__), 'chroma_db')}")
        try:
            count = rag_engine.vector_store._collection.count()
            print(f"Indexed Chunks: {count}")
        except:
            print("Status: Empty or Error")
        print("="*30 + "\n")

    else:
        parser.print_help()

if __name__ == "__main__":
    main()
