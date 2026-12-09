"""Stream active APPRIL rows by header, including shared or inline Excel strings."""
import json
import os
from pathlib import Path
from openpyxl import load_workbook

work=Path(os.environ['EPA_WORK'])
required={'REG_NUM','REG_TYPE','STATUS_GROUP','PESTICIDE_TYPE','SITES','PESTS','COMPANY_NAME','SIGNAL_WORD','RUP_FLAG','LABEL_NAMES'}
book=load_workbook(work/'appril.xlsx',read_only=True,data_only=True)
with (work/'appril-active.ndjson').open('w') as out:
    rows=book.worksheets[0].values
    header=next(rows)
    if not required <= set(header): raise ValueError('APPRIL schema changed')
    fields={key:header.index(key) for key in required}
    count=0
    for row in rows:
        if row[fields['STATUS_GROUP']]!='Active':continue
        out.write(json.dumps({k:str(row[i] or '').strip() for k,i in fields.items()})+'\n')
        count+=1
book.close()
if count<20000:raise ValueError('Incomplete APPRIL export')
print(count,'active APPRIL rows')
