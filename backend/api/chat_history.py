"""Per-user persistent chat history routes (30-day retention)."""
from fastapi import APIRouter, Depends

from db import chat_store

from .accounts import current_user

router = APIRouter()


@router.get("/chat/history")
def get_chat_history(user_id: str = Depends(current_user)):
    return {"turns": chat_store.list_turns(user_id)}


@router.delete("/chat/history")
def clear_chat_history(user_id: str = Depends(current_user)):
    chat_store.clear_turns(user_id)
    return {"cleared": True}
