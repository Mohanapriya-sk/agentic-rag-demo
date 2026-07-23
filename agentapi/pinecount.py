import os
import json
from pinecone import Pinecone
from dotenv import load_dotenv
load_dotenv()

db_details = json.loads(os.getenv("PINECONE_KEY"))
pc = Pinecone(api_key=db_details["api_key"])

index = pc.Index(db_details["index_name"])

all_ids = []
for ids in index.list(namespace='__default__'):
    all_ids.extend(ids)

unique_paper_ids = set()
BATCH_SIZE = 100
for i in range(0, len(all_ids), BATCH_SIZE):
    batch_ids = all_ids[i:i+BATCH_SIZE]
    response = index.fetch(ids=batch_ids, namespace='__default__')
    for v in response['vectors'].values():
        meta = v.get('metadata', {})
        paper_id = meta.get('paper_id')
        if paper_id:
            unique_paper_ids.add(paper_id)

print(f"Total unique paper_id count: {len(unique_paper_ids)}")
