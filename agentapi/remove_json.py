import json

file_path = 'data/full_text_Hypertension.json'  # Replace with your JSON file path

def contains_melasma(obj):
    if isinstance(obj, str):
        return 'melasma' in obj.lower()
    if isinstance(obj, list):
        return any(contains_melasma(item) for item in obj)
    if isinstance(obj, dict):
        return any(contains_melasma(v) for v in obj.values())
    return False

def remove_melasma(data):
    if isinstance(data, list):
        return [remove_melasma(item) for item in data if not contains_melasma(item)]
    if isinstance(data, dict):
        return {k: remove_melasma(v) for k, v in data.items() if not contains_melasma(v)}
    return data

with open(file_path, 'r', encoding='utf-8') as f:
    data = json.load(f)

cleaned = remove_melasma(data)

with open(file_path, 'w', encoding='utf-8') as f:
    json.dump(cleaned, f, ensure_ascii=False, indent=2)

print('Removed entries containing "melasma".')
