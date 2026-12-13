"""Deterministic, offline-only producer for 240 original quantitative questions.

Usage: python -B scripts/dec13/quantitative_generate.py --output <path.json>
No SQL, credentials, network, uploader, or app-release operation is included.
"""
import argparse
import importlib
import json
from pathlib import Path
from random import Random
import sys
sys.dont_write_bytecode = True

MODULES = ['stats','rates','arithmetic','percent','geometry','sufficiency','sets_probability']
FREE_BY_GROUP_BAND = {
    'statistics': [4,7,3], 'rates': [3,6,3], 'arithmetic': [2,5,3],
    'percent_ratios': [3,5,2], 'geometry': [2,4,2], 'sufficiency': [2,3,2],
    'sets': [1,3,2], 'probability': [1,3,1],
}


def authored_rows():
    from quantitative_common import ROWS
    ROWS.clear()
    for name in MODULES:
        importlib.import_module('quantitative_' + name).build()
    return list(ROWS)


def make_questions(rows):
    rng = Random(20261213)
    free = set()
    for group, allocation in FREE_BY_GROUP_BAND.items():
        indexes = [i for i,r in enumerate(rows) if r['group'] == group]
        subtypes = {rows[i]['subtype'] for i in indexes}
        # Deterministically choose a spread that represents every planned subtype.
        for _ in range(1000):
            selected = set()
            for band, n in enumerate(allocation,1):
                candidates = [i for i in indexes if rows[i]['band'] == band]
                selected.update(rng.sample(candidates,n))
            if {rows[i]['subtype'] for i in selected} == subtypes:
                free.update(selected)
                break
        else:
            raise AssertionError('Unable to distribute free items: ' + group)
    positions = {}
    for access in ('free','premium'):
        indexes = [i for i in range(len(rows)) if (i in free) == (access == 'free')]
        assert len(indexes) % 4 == 0
        keys = list(range(4)) * (len(indexes)//4)
        rng.shuffle(keys)
        positions.update(zip(indexes,keys))
    result=[]
    for i,r in enumerate(rows):
        at=positions[i]
        wrong=list(r['distractors'])
        rng.shuffle(wrong)
        options=[]
        for p in range(4):
            options.append({'id':'abcd'[p], 'text':r['answer'] if p==at else wrong.pop(), 'isCorrect':p==at})
        item={
            'id':f'exp26_quantitative_{i+1:03d}', 'subskillId':r['subskillId'],
            'family':r['family'], 'question_text':r['question_text'],
            'options':options, 'correct_answer':'abcd'[at], 'explanation':r['explanation'],
            'difficulty':{1:2,2:5,3:8}[r['band']],
            'access_level':'free' if i in free else 'premium',
        }
        for key in ('reading_passage','media_url','media_type'):
            if key in r:
                item[key]=r[key]
        result.append(item)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    rows=authored_rows()
    result=make_questions(rows)
    # Run the independent solver before writing an artifact.
    from quantitative_verify import verify
    summary=verify(rows,result)
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    args.output.with_suffix('.verification.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'output':str(args.output),**{k:v for k,v in summary.items() if k!='models'}},ensure_ascii=False))


if __name__ == '__main__':
    main()
