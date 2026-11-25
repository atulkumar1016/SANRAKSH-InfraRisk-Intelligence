import sys
from pathlib import Path

PHASE2_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PHASE2_DIR))

from config.logging_config import get_logger

logger = get_logger("SANRAKSH.Test")

logger.info("Logging system test successful")
logger.warning("This is a warning test")
logger.error("This is an error test")