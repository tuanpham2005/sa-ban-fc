from collections import defaultdict

import pandas as pd


def match_data(match):
    row = {
        key: getattr(match, key)
        for key in [
            'id',
            'squad_id',
            'mode',
            'played_on',
            'gameplay_id',
            'formation_id',
            'tactic_version',
            'rank',
            'experiment',
            'variant',
            'goals_for',
            'goals_against',
            'note',
        ]
    }
    row.update(
        {
            key: getattr(match.stats, key, None)
            for key in ['shots', 'on_target', 'possession', 'pass_accuracy', 'scorers', 'defensive_errors']
        }
    )
    row['result'] = (
        'win'
        if match.goals_for > match.goals_against
        else 'draw'
        if match.goals_for == match.goals_against
        else 'loss'
    )
    return row


def summarize(matches):
    if not matches:
        return dict(
            matches=0,
            wins=0,
            draws=0,
            losses=0,
            win_rate=None,
            goals_per_match=None,
            conceded_per_match=None,
            goal_difference=0,
            clean_sheet_rate=None,
            shot_conversion=None,
            shots_sample=0,
        )
    frame = pd.DataFrame(matches)
    counts = frame['result'].value_counts()
    valid_shots = frame[frame['shots'].notna() & (frame['shots'].fillna(0) > 0)]
    count = len(frame)
    return dict(
        matches=count,
        wins=int(counts.get('win', 0)),
        draws=int(counts.get('draw', 0)),
        losses=int(counts.get('loss', 0)),
        win_rate=round(int(counts.get('win', 0)) * 100 / count, 1),
        goals_per_match=round(float(frame['goals_for'].mean()), 2),
        conceded_per_match=round(float(frame['goals_against'].mean()), 2),
        goal_difference=int((frame['goals_for'] - frame['goals_against']).sum()),
        clean_sheet_rate=round(float((frame['goals_against'] == 0).mean()) * 100, 1),
        shot_conversion=round(float(valid_shots['goals_for'].sum() / valid_shots['shots'].sum()) * 100, 1)
        if len(valid_shots)
        else None,
        shots_sample=len(valid_shots),
    )


def breakdown(matches, field):
    groups = defaultdict(list)
    for match in matches:
        groups[match[field]].append(match)
    return [
        dict(key=key, **summarize(rows))
        for key, rows in sorted(groups.items(), key=lambda item: (-len(item[1]), item[0]))
    ]


def experiments(matches):
    groups = defaultdict(lambda: {'A': [], 'B': []})
    for match in matches:
        if match['variant']:
            key = (
                match['experiment'].strip().casefold(),
                match['mode'],
                match['gameplay_id'],
                match['rank'].strip().casefold(),
            )
            groups[key][match['variant']].append(match)
    results = []
    for (_, mode, gameplay, rank), variants in groups.items():
        a, b = (summarize(variants[key]) for key in ('A', 'B'))
        active = variants['A'] + variants['B']
        shapes = {key: sorted({row['formation_id'] for row in variants[key]}) for key in variants}
        risks = []
        if min(a['matches'], b['matches']) < 10:
            risks.append('Mẫu nhỏ. Cần thêm trận ở cả hai nhóm trước khi diễn giải chênh lệch.')
        if not rank:
            risks.append('Thiếu bậc xếp hạng.')
        if all(shapes.values()) and shapes['A'] != shapes['B']:
            risks.append('Hai nhóm dùng sơ đồ khác nhau. Chênh lệch bao gồm ảnh hưởng của sơ đồ.')
        results.append(
            dict(
                experiment=active[0]['experiment'],
                mode=mode,
                gameplay_id=gameplay,
                rank=active[0]['rank'],
                a=a,
                b=b,
                formations=shapes,
                warnings=risks,
                win_rate_delta=round(b['win_rate'] - a['win_rate'], 1)
                if all(item['win_rate'] is not None for item in (a, b))
                else None,
            )
        )
    return results


def report(matches):
    chronology = [
        dict(
            date=row['played_on'],
            goals_for=row['goals_for'],
            goals_against=row['goals_against'],
            points={'win': 3, 'draw': 1, 'loss': 0}[row['result']],
        )
        for row in reversed(matches[:20])
    ]
    return dict(
        summary=summarize(matches),
        timeline=chronology,
        experiments=experiments(matches),
        by_formation=breakdown(matches, 'formation_id'),
        by_tactic=breakdown(matches, 'tactic_version'),
        by_mode=breakdown(matches, 'mode'),
    )
