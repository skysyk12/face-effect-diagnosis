"""
DermaGuard AI - Main Entry Point

Usage:
    python -m dermaguard.main [command] [options]
    dermaguard [command] [options]  # If installed
"""

from .interfaces.cli import main

if __name__ == "__main__":
    main()
