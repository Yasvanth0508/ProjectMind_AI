from app.services.llm_service import client, generation_args, NO_EVIDENCE


def stream_rag_response(question, retrieved_chunks, conversation_history, empty_message=None, *, mode="ask"):
    if not retrieved_chunks:
        yield empty_message or NO_EVIDENCE
        return
    args = generation_args(question, retrieved_chunks, conversation_history, mode=mode)
    for chunk in client.models.generate_content_stream(**args):
        if chunk.text:
            yield chunk.text
