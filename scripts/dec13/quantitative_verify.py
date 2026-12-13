"""Independent exact-arithmetic and finite-model regression checks.

The producer never derives the answer from these proofs. Authored answers and
the exported correct option must both match the independent computed value.
"""
import argparse
import ast
from base64 import b64decode
from collections import Counter
from copy import deepcopy
from fractions import Fraction as F
from functools import lru_cache
from itertools import combinations, permutations, product
import json
import math
import operator
from pathlib import Path
import re
import statistics
import sys
import xml.etree.ElementTree as ET
sys.dont_write_bytecode = True

PLAN = {
 'statistics': {'tables':18,'charts':12,'median_frequency':10,'missing_statistic':8},
 'rates': {'joint_work':14,'relative_motion':12,'changing_rate':8,'schedules':6},
 'arithmetic': {'fractions':10,'units':8,'estimation':8,'elapsed_time':6},
 'percent_ratios': {'inverse_percent':12,'successive_percent':10,'mixtures_ratios':10},
 'geometry': {'composite_area':10,'similarity_scale':10,'solid_geometry':8},
 'sufficiency': {'one_sufficient':8,'both_required':8,'both_or_neither':8},
 'sets': {'two_sets':8,'three_sets':6,'set_bounds':6},
 'probability': {'without_replacement':6,'conditional_probability':6,'complement_counting':4},
}


def root(x):
    x=F(x)
    a,b=math.isqrt(x.numerator),math.isqrt(x.denominator)
    return F(a,b) if a*a==x.numerator and b*b==x.denominator else math.sqrt(x)


def closest(target, options):
    ranked=sorted((abs(target-v),v) for v in options)
    assert ranked[0][0] < ranked[1][0], 'Ambiguous nearest option'
    return ranked[0][1]


FUNCTIONS={'min':min,'max':max,'abs':abs,'sum':sum,'ceil':math.ceil,'floor':math.floor,
           'sqrt':root,'median':statistics.median,'mode':statistics.mode,'closest':closest,
           'lcm':math.lcm,'len':len,'set':set,'all':all,'any':any,'range':range}
OPS={ast.Add:operator.add,ast.Sub:operator.sub,ast.Mult:operator.mul,
     ast.Div:lambda a,b:F(a)/F(b),ast.FloorDiv:operator.floordiv,ast.Mod:operator.mod,
     ast.Pow:operator.pow}
COMPS={ast.Eq:operator.eq,ast.NotEq:operator.ne,ast.Lt:operator.lt,ast.LtE:operator.le,
       ast.Gt:operator.gt,ast.GtE:operator.ge,ast.In:lambda a,b:a in b,
       ast.NotIn:lambda a,b:a not in b}


@lru_cache(maxsize=2048)
def parse_expression(expression):
    return ast.parse(expression,mode='eval').body


def calculate(expression, variables=None):
    """Small whitelisted AST interpreter; no eval, network, filesystem or imports."""
    env={**FUNCTIONS,**(variables or {})}
    def visit(n, e):
        if isinstance(n,ast.Constant):
            return F(str(n.value)) if isinstance(n.value,float) else n.value
        if isinstance(n,ast.Name):
            return e[n.id]
        if isinstance(n,(ast.List,ast.Tuple,ast.Set)):
            vals=[visit(v,e) for v in n.elts]
            return set(vals) if isinstance(n,ast.Set) else vals
        if isinstance(n,ast.BinOp):
            return OPS[type(n.op)](visit(n.left,e),visit(n.right,e))
        if isinstance(n,ast.UnaryOp):
            return {ast.USub:operator.neg,ast.UAdd:operator.pos,ast.Not:operator.not_}[type(n.op)](visit(n.operand,e))
        if isinstance(n,ast.BoolOp):
            vals=(visit(v,e) for v in n.values)
            return all(vals) if isinstance(n.op,ast.And) else any(vals)
        if isinstance(n,ast.Compare):
            prev=visit(n.left,e)
            for op,right in zip(n.ops,n.comparators):
                following=visit(right,e)
                if not COMPS[type(op)](prev,following):
                    return False
                prev=following
            return True
        if isinstance(n,ast.Subscript):
            return visit(n.value,e)[visit(n.slice,e)]
        if isinstance(n,ast.Call):
            if isinstance(n.func,ast.Attribute):
                assert n.func.attr=='count'
                f=visit(n.func.value,e).count
            else:
                assert isinstance(n.func,ast.Name) and n.func.id in FUNCTIONS
                f=FUNCTIONS[n.func.id]
            return f(*(visit(a,e) for a in n.args))
        if isinstance(n,ast.GeneratorExp):
            assert len(n.generators)==1
            g=n.generators[0]
            assert isinstance(g.target,ast.Name) and not g.is_async
            def generate():
                for val in visit(g.iter,e):
                    local={**e,g.target.id:val}
                    if all(visit(cond,local) for cond in g.ifs):
                        yield visit(n.elt,local)
            return generate()
        raise AssertionError(f'Unsupported proof syntax: {ast.dump(n)}')
    return visit(parse_expression(expression),env)


def solve(proof):
    if isinstance(proof,str):
        return calculate(proof),None
    kind=proof['type']
    if kind=='sufficiency':
        names=list(proof['domain'])
        domains=[range(a,b+1) for a,b in proof['domain'].values()]
        models=[dict(zip(names,values)) for values in product(*domains)]
        models=[m for m in models if calculate(proof['base'],m)]
        s1,s2=proof['statements']
        subsets=[[m for m in models if calculate(s,m)] for s in (s1,s2,f'({s1}) and ({s2})')]
        outputs=[{calculate(proof['target'],m) for m in ms} for ms in subsets]
        assert all(outputs),'Inconsistent sufficiency statements'
        a,b,c=[len(o)==1 for o in outputs]
        answer='both' if a and b else 'first' if a else 'second' if b else 'joint' if c else 'neither'
        witnesses=[]
        for ms in subsets:
            seen={}
            for m in ms:
                v=calculate(proof['target'],m)
                seen.setdefault(str(v),m)
                if len(seen)==2:
                    break
            witnesses.append(seen)
        return answer,{'classification':answer,'model_counts':list(map(len,subsets)),'witnesses':witnesses}
    if kind=='integer_range':
        vals=[x for x in range(proof['min'],proof['max']+1) if calculate(proof['predicate'],{'x':x})]
        assert vals
        if proof['select']=='only':
            assert len(vals)==1
            return vals[0],None
        return max(vals),None
    if kind=='unique_interval':
        low,high=calculate(proof['low']),calculate(proof['high'])
        vals=[calculate(v) for v in proof['candidates'] if low<calculate(v)<high]
        assert len(vals)==1
        return vals[0],None
    if kind=='containing_interval':
        low,high=map(calculate,proof['actual'])
        vals=[i for i,(a,b) in enumerate(proof['candidates']) if a<=low<=high<=b]
        assert len(vals)==1
        return vals[0],None
    if kind=='draw':
        pop=proof['population']
        samples=(tuple(pop[i] for i in indexes) for indexes in permutations(range(len(pop)),proof['draws']))
    elif kind in ('finite','count'):
        samples=product(*(range(a,b+1) for a,b in proof['ranges']))
    elif kind=='selection_count':
        samples=combinations(range(proof['n']),proof['k'])
    else:
        raise AssertionError('Unknown proof kind '+kind)
    total=matching=0
    for sample in samples:
        if calculate(proof.get('condition','True'),{'sample':sample}):
            total+=1
            matching+=bool(calculate(proof['event'],{'sample':sample}))
    assert total>0
    return (matching if kind in ('count','selection_count') else F(matching,total)),{'sample_space':total,'favorable':matching}


def normalized_option(s):
    """Catch exact, typographical, and simple fractional/decimal duplicates."""
    s=re.sub(r'\s+',' ',s.strip())
    pure=s.replace('⅓','+1/3').replace('⅔','+2/3')
    if re.fullmatch(r'[0-9.+/ -]+',pure):
        try:
            return ('numeric',calculate(pure))
        except (AssertionError,SyntaxError,ZeroDivisionError):
            pass
    return ('text',s)


def verify(rows,items):
    assert len(rows)==len(items)==240
    assert len({r['family'] for r in rows})==240, 'Repeated family label'
    expected=[f'exp26_quantitative_{i:03d}' for i in range(1,241)]
    assert [q['id'] for q in items]==expected
    actual={group:dict(Counter(r['subtype'] for r in rows if r['group']==group)) for group in PLAN}
    assert actual==PLAN,(actual,PLAN)
    assert Counter(r['band'] for r in rows)=={1:60,2:120,3:60}
    assert Counter(q['difficulty'] for q in items)=={2:60,5:120,8:60}
    assert Counter(q['access_level'] for q in items)=={'free':72,'premium':168}
    assert Counter(q['difficulty'] for q in items if q['access_level']=='free')=={2:18,5:36,8:18}
    assert Counter(q['correct_answer'] for q in items)==dict.fromkeys('abcd',60)
    repo=Path(__file__).resolve().parents[2]
    taxonomy=(repo/'data/questionTaxonomy.ts').read_text(encoding='utf-8')
    tax=json.loads(re.search(r'TAXONOMY_SUBSKILLS:[^=]*= (\[\n.*?\n\]);',taxonomy,re.S)[1])
    ids={t['id'] for t in tax}
    prompts=set()
    media_count=0
    models={}
    errors=[]
    for row,item in zip(rows,items):
        ident=item['id']
        try:
            assert item['subskillId'] in ids
            assert re.fullmatch(r'[a-z][a-z0-9_]+',item['family'])
            assert len(item['question_text'])>=35 and len(item['explanation'])>=45
            assert re.search('[א-ת]',item['question_text']) and re.search('[א-ת]',item['explanation'])
            assert not re.search(r'TODO|TBD|PLACEHOLDER|lorem|שאלה לדוגמה',item['question_text'])
            normalized=re.sub(r'\s+',' ',item['question_text']).strip()
            assert normalized not in prompts,'Duplicate question text'
            prompts.add(normalized)
            options=item['options']
            assert [o['id'] for o in options]==list('abcd')
            assert len({normalized_option(o['text']) for o in options})==4,'Equivalent answer options'
            flagged=[o for o in options if o['isCorrect']]
            assert len(flagged)==1 and flagged[0]['id']==item['correct_answer']
            assert flagged[0]['text']==row['answer'],'Exported key disagrees with authored answer'
            actual_value,detail=solve(row['proof'])
            if row['proof'].__class__==dict and row['proof']['type']=='sufficiency':
                assert actual_value==row['value'],(actual_value,row['value'])
            else:
                expected_value=calculate(row['value'])
                assert actual_value==expected_value or abs(float(actual_value)-float(expected_value))<1e-10,(actual_value,expected_value)
            if detail:
                models[ident]=detail
            if 'media_url' in item:
                assert item['media_type']=='image'
                prefix='data:image/svg+xml;base64,'
                assert item['media_url'].startswith(prefix)
                raw=b64decode(item['media_url'][len(prefix):],validate=True).decode('utf-8')
                document=ET.fromstring(raw)
                assert document.tag.endswith('svg') and document.attrib['viewBox'].startswith('0 0 ')
                assert int(document.attrib['width'])>=560 and int(document.attrib['height'])>=100
                assert not re.search(r'<(?:script|foreignObject)|https?://(?!www.w3.org/2000/svg)',raw)
                visible=list(document.iter())
                assert sum(e.tag.split('}')[-1] in ('path','rect','circle','polyline') for e in visible)>=2
                assert sum(e.tag.split('}')[-1]=='text' for e in visible)>=1
                media_count+=1
            if row['subtype'] in ('tables','charts','composite_area','similarity_scale','solid_geometry'):
                assert 'media_url' in item,'Required visual missing'
            if row['subtype'] in ('tables','charts'):
                assert item.get('reading_passage','').startswith('נתוני '),'Accessible data alternative missing'
        except Exception as exc:
            errors.append(f'{ident} ({row["family"]}): {exc}')
    assert not errors,'\n'.join(errors)
    suff=Counter(v['classification'] for v in models.values() if 'classification' in v)
    assert suff=={'first':4,'second':4,'joint':8,'both':4,'neither':4},suff
    return {'count':len(items),'subtypes':actual,'difficulty':dict(Counter(q['difficulty'] for q in items)),
            'access':dict(Counter(q['access_level'] for q in items)),
            'answer_positions':dict(Counter(q['correct_answer'] for q in items)),
            'media_count':media_count,'sufficiency_classifications':dict(suff),'models':models}


def regressions(rows,items):
    """Ensure checks actually detect content/key/media damage, not just execute."""
    trials=[]
    bad=deepcopy(rows);bad[0]['value']='481';trials.append((bad,items,'wrong numeric answer'))
    bad=deepcopy(items);bad[0]['options'][0]['isCorrect']=not bad[0]['options'][0]['isCorrect'];trials.append((rows,bad,'key mismatch'))
    bad=deepcopy(items);bad[0]['options'][1]['text']=bad[0]['options'][0]['text'];trials.append((rows,bad,'duplicate option'))
    bad=deepcopy(items);del bad[0]['media_url'];trials.append((rows,bad,'missing chart/table'))
    for rs,qs,label in trials:
        try:
            verify(rs,qs)
        except AssertionError:
            continue
        raise AssertionError('Regression escaped validation: '+label)
    assert calculate('1/3+1/6')==F(1,2)
    assert calculate('(0.92-0.8)*50')==6
    assert normalized_option('0.5')==normalized_option('1/2')
    return len(trials)+3


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--artifact',type=Path)
    args=parser.parse_args()
    from quantitative_generate import authored_rows,make_questions
    rows=authored_rows()
    items=make_questions(rows)
    if args.artifact:
        loaded=json.loads(args.artifact.read_text(encoding='utf-8-sig'))
        assert loaded==items,'Artifact differs from deterministic source'
    result=verify(rows,items)
    result['negative_regressions_and_solver_checks']=regressions(rows,items)
    result.pop('models')
    print(json.dumps(result,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()
