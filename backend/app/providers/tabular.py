import json
from abc import ABC, abstractmethod
from io import StringIO

import pandas as pd
from fastapi import HTTPException, UploadFile
from pydantic import ValidationError


class DataProvider(ABC):
    @abstractmethod
    def records(self, content: str) -> list[dict]: ...


class JsonProvider(DataProvider):
    def records(self, content):
        return json.loads(content)


class CsvProvider(DataProvider):
    def records(self, content):
        frame = pd.read_csv(StringIO(content), dtype=str, keep_default_na=False, nrows=501)
        return [
            {key: value.strip() for key, value in row.items() if value.strip()} for row in frame.to_dict('records')
        ]


async def validated_upload(file: UploadFile, schema) -> list:
    filename = (file.filename or '').lower()
    provider = (
        JsonProvider() if filename.endswith('.json') else CsvProvider() if filename.endswith('.csv') else None
    )
    if not provider:
        raise HTTPException(415, 'Chọn tệp CSV hoặc JSON.')
    content = await file.read(1_000_001)
    if len(content) > 1_000_000:
        raise HTTPException(413, 'Tệp tối đa 1 MB.')
    try:
        rows = provider.records(content.decode('utf-8-sig'))
    except (UnicodeError, ValueError) as exc:
        raise HTTPException(422, 'Không đọc được tệp UTF-8 CSV/JSON.') from exc
    if not isinstance(rows, list) or not 1 <= len(rows) <= 500:
        raise HTTPException(422, 'Tệp cần từ 1 đến 500 bản ghi.')
    result = []
    for index, row in enumerate(rows, start=1):
        try:
            result.append(schema.model_validate(row))
        except ValidationError as exc:
            fields = ', '.join(
                '.'.join(str(part) for part in error['loc']) or 'dữ liệu' for error in exc.errors()[:5]
            )
            raise HTTPException(422, f'Dòng {index} chưa hợp lệ: {fields}.') from exc
    return result
