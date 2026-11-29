from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.api import intelligence
from app.core.config import Settings
from app.main import create_app
from app.models import User
from app.providers.openai_service import VisibleCard


@pytest.fixture
def client():
    with TestClient(create_app(Settings(database_url='sqlite:///:memory:'))) as client:
        yield client


def demo(client):
    data = client.get('/api/catalog/demo').json()
    data.pop('cards')
    return data


def sign_up(client, name='analyst'):
    return client.post(
        '/api/auth/register',
        json={'email': f'{name}@example.test', 'display_name': name, 'password': ' qa-password demo '},
    )


def sample_match(**changes):
    return {
        'mode': 'manager',
        'played_on': '2026-11-20',
        'formation_id': '4-2-3-1',
        'tactic_version': 'Test A',
        'rank': 'Tinh Anh I',
        'goals_for': 2,
        'goals_against': 1,
        **changes,
    }


def test_catalog_search_and_analysis_modes(client):
    catalog = client.get('/api/catalog').json()
    assert len(catalog['formations']) == 14
    assert len(catalog['presets']) == 12
    assert client.get('/api/players?q=adrian%20vega').json()['total'] == 2
    assert client.get('/api/players?position=GK&status=demo').json()['total'] == 3
    conditions = {'squad': demo(client)}
    manager = client.post('/api/analysis', json={**conditions, 'mode': 'manager'}).json()
    manually = client.post('/api/analysis', json={**conditions, 'mode': 'manual'}).json()
    assert manager['starters'] == 11 and manager['salary_cap'] == 310
    assert manager['components']['meta_compatibility'] is None and manager['data_status'] == 'demo'
    assert manager['slot_scores']['3-0']['score'] != manually['slot_scores']['3-0']['score']
    assert 'predicted_win_rate' not in manager


def test_garena_catalog_and_starter_use_only_published_card_data(client):
    response = client.get('/api/players?q=kylian%20mbappe&status=verified').json()
    assert response['total'] == 1
    card = response['items'][0]
    assert (card['season'], card['ovr'], card['salary']) == ('26TOTS', 126, 33)
    assert card['stats']['finishing'] == 133
    assert 'strength' not in card['stats'] and card['attack_work'] is None
    assert card['published_on'] == '2026-06-29' and card['source'].startswith('https://fconline.garena.vn/')
    assert client.get('/api/players?status=verified&max_bp=9000000000000000').json()['total'] == 0
    keeper = client.get('/api/players?q=tran%20trung%20kien&position=GK&status=verified').json()['items'][0]
    assert keeper['stats']['gk_reflexes'] == 119
    assert 'Phản ứng nhanh GK' in keeper['traits']
    score = client.get(f'/api/players/{card["id"]}/score?position=ST&mode=manager').json()
    assert score['score'] is not None and score['coverage'] == 80
    assert {'physical', 'passing', 'traits'} <= set(score['missing'])

    starter = client.get('/api/catalog/starter').json()
    cards = starter.pop('cards')
    assert len(cards) == len({row['player_id'] for row in cards}) == 11
    assert {row['status'] for row in cards} == {'verified'}
    for mode in ('manager', 'manual'):
        result = client.post('/api/analysis', json={'squad': starter, 'mode': mode}).json()
        assert result['starters'] == 11 and result['salary'] == 303 and result['salary_cap'] == 310
        assert result['bp'] is None and result['missing_prices'] == 11
        assert all(score['fit'] in {'primary', 'secondary'} for score in result['slot_scores'].values())
        assert any(conflict['code'] == 'published-coverage' for conflict in result['conflicts'])
    recommendation = client.post(
        '/api/coach', json={'squad': starter, 'mode': 'manager', 'question': 'Giữ nguyên 11 cầu thủ'}
    ).json()
    assert recommendation['source'] == 'rules'
    assert recommendation['optimization']['options']


def test_fifaaddict_cards_are_filterable_and_keep_shared_player_identity(client):
    data = client.get('/api/players?provider=fifaaddict_vn').json()
    assert data['total'] == 8
    assert all(
        card['fifaaddict'] and card['status'] == 'unverified' and card['bp'] is None for card in data['items']
    )
    right_back = client.get('/api/players?provider=fifaaddict_vn&position=RB').json()['items'][0]
    assert (right_back['name'], right_back['season'], right_back['salary']) == ('Phạm Xuân Mạnh', '25VB', 24)
    assert right_back['source'] == 'https://vn.fifaaddict.com/fo4db/pidopybjgzkw'
    assert right_back['stats']['crossing'] == 116 and 'marking' not in right_back['stats']
    score = client.get(f'/api/players/{right_back["id"]}/score?position=RB&mode=manager').json()
    assert score['fit'] == 'primary' and 0 < score['coverage'] < 100
    assert client.get('/api/players?provider=fifaaddict_vn&status=verified').json()['total'] == 0

    hau_cards = client.get('/api/players?q=doan+van+hau').json()['items']
    assert [card['season'] for card in hau_cards] == ['26VB', '25VB']
    assert len({card['player_id'] for card in hau_cards}) == 1
    pair = client.get('/api/players', params=[('card_id', card['id']) for card in hau_cards]).json()
    assert pair['items'] == hau_cards
    assert client.get('/api/players?card_id=0').status_code == 422


def test_auth_owner_isolation_stale_writes_and_tactic_versions(client):
    squad = demo(client)
    assert client.post('/api/squads', json=squad).status_code == 401
    response = sign_up(client, 'owner')
    assert response.status_code == 201 and 'HttpOnly' in response.headers['set-cookie']
    team = client.post('/api/squads', json=squad).json()
    url = f'/api/squads/{team["id"]}'
    tactics = {
        'gameplay_id': 'vn-2026-11',
        'revision': 1,
        'tactics': {'individual': {'gk': {'role': 'stay', 'skills': ['safe-hands']}}},
    }
    updated = client.put(url + '/tactics/manager', json=tactics)
    assert updated.json()['revision'] == 2
    invalid = {**tactics, 'revision': 2, 'tactics': {'individual': {'gk': {'role': 'overlap'}}}}
    assert client.put(url + '/tactics/manual', json=invalid).status_code == 422
    assert client.put(url, json={**squad, 'revision': 1}).status_code == 409
    new_version = client.put(url, json={**squad, 'name': 'Đổi tên', 'revision': 2}).json()
    assert new_version['revision'] == 3
    assert [item['revision'] for item in client.get(url + '/versions').json()] == [3, 2, 1]
    copy = client.post(url + '/copy').json()
    assert copy['id'] != team['id'] and copy['tactics']['manager']['tactics']['individual']['gk']['skills'] == [
        'safe-hands'
    ]
    assert client.get('/api/admin/weights').status_code == 403
    assert client.post('/api/auth/logout').status_code == 204
    assert (
        client.post(
            '/api/auth/login', json={'email': 'owner@example.test', 'password': 'qa-password demo'}
        ).status_code
        == 401
    )
    assert (
        client.post(
            '/api/auth/login', json={'email': 'OWNER@example.test', 'password': ' qa-password demo '}
        ).status_code
        == 200
    )
    client.post('/api/auth/logout')
    assert sign_up(client, 'other').status_code == 201
    assert client.get(url).status_code == 404


def test_optimizer_enforces_constraints_and_coach_uses_rules(client):
    squad = demo(client)
    squad['members'][0]['locked'] = True
    versions = ['4-2-3-1', '4-2-2-2', '4-3-3', '4-1-2-3', '4-4-2', '3-4-3']
    payload = {'mode': 'manager', 'squad': squad, 'formation_ids': versions}
    result = client.post('/api/optimizer', json=payload).json()
    assert len(result['options']) == 5 and result['formations_tested'] == len(versions)
    for option in result['options']:
        assert len({member['card_id'] for member in option['members']}) == 11
        assert option['analysis']['salary'] <= option['analysis']['salary_cap']
        assert (
            next(member['card_id'] for member in option['members'] if member['slot'] == 'gk')
            == squad['members'][0]['card_id']
        )
    impossible = client.post('/api/optimizer', json={**payload, 'squad': {**squad, 'budget': 1}}).json()
    assert not impossible['options'] and impossible['reason']
    invalid_color = client.post('/api/optimizer', json={**payload, 'require_team_color': True})
    assert invalid_color.status_code == 422
    result = client.post(
        '/api/coach', json={**payload, 'question': 'Giữ nguyên 11 cầu thủ, không mua thêm', 'use_llm': True}
    ).json()
    assert result['source'] == 'rules' and result['llm_status']
    assert all(option['changes'] == 0 for option in result['optimization']['options'])


def test_no_duplicate_identity_with_different_cards(client):
    cards = client.get('/api/players?q=adrian%20vega').json()['items']
    squad = demo(client)
    squad['members'] = [item for item in squad['members'] if item['slot'] not in {'3-0', 'bench-1'}]
    squad['members'].extend(
        [{'slot': '3-0', 'card_id': cards[0]['id']}, {'slot': 'bench-1', 'card_id': cards[1]['id']}]
    )
    assert client.post('/api/analysis', json={'mode': 'manager', 'squad': squad}).status_code == 422


def test_optimizer_keeps_distinct_people_and_team_color_under_budget(client):
    cards = client.get('/api/players?status=demo&limit=32').json()['items']
    by_id = {card['id']: card for card in cards}
    payload = {
        'mode': 'manual',
        'squad': {**demo(client), 'color_id': 'iberia', 'budget': 1_200_000_000_000},
        'pool': list(by_id),
        'formation_ids': ['4-2-3-1'],
        'require_team_color': True,
    }
    response = client.post('/api/optimizer', json=payload)
    assert response.status_code == 200
    option = response.json()['options'][0]
    members = [by_id[member['card_id']] for member in option['members']]
    assert len({card['player_id'] for card in members}) == 11
    assert sum('iberia' in card['team_colors'] for card in members) >= 8
    assert sum(card['bp'] for card in members) <= payload['squad']['budget']


def test_match_import_and_ab_respect_rank_and_mode(client):
    sign_up(client)
    entries = [
        sample_match(experiment='Hạ khối', variant='A', goals_for=0, goals_against=1),
        sample_match(experiment='Hạ khối', variant='B', shots=8, on_target=5),
        sample_match(experiment='Hạ khối', variant='B', rank='Tinh Anh II'),
        sample_match(experiment='Hạ khối', variant='B', mode='manual'),
    ]
    for item in entries:
        assert client.post('/api/matches', json=item).status_code == 201
    invalid = '[{"mode":"invalid"}]'
    assert (
        client.post('/api/matches/import', files={'file': ('bad.json', invalid, 'application/json')}).status_code
        == 422
    )
    csv = (
        'mode,played_on,formation_id,tactic_version,goals_for,goals_against\nmanager,2026-11-21,4-2-3-1,Test,2,1\n'
    )
    assert client.post('/api/matches/import', files={'file': ('ok.csv', csv, 'text/csv')}).json()['imported'] == 1
    result = client.get('/api/matches').json()
    assert result['total'] == 5
    report = result['analytics']
    assert len(report['experiments']) == 3 and report['summary']['shot_conversion'] == 25
    same = next(
        item for item in report['experiments'] if item['mode'] == 'manager' and item['rank'] == 'Tinh Anh I'
    )
    assert (same['a']['matches'], same['b']['matches']) == (1, 1)
    assert same['warnings']


def test_admin_config_and_meta_import_show_source(client):
    sign_up(client)
    assert client.put('/api/admin/weights/manager/ST', json={'weights': {'finishing': 1}}).status_code == 403
    with client.app.state.sessions() as db:
        user = db.scalar(select(User))
        user.role_name = 'admin'
        db.commit()
    assert client.put('/api/admin/weights/manager/ST', json={'weights': {'fake': 1}}).status_code == 422
    assert client.put('/api/admin/weights/manager/ST', json={'weights': {'finishing': 1}}).status_code == 200
    csv = (
        'gameplay_id,mode,formation_id,observed_on,source,rank,matches,usage_pct,status\n'
        'vn-2026-11,manager,4-2-3-1,2024-01-01,QA Test Dataset,Tinh Anh I,50,36,verified\n'
    )
    assert (
        client.post('/api/admin/meta/import', files={'file': ('meta.csv', csv, 'text/csv')}).json()['imported']
        == 1
    )
    assert client.get('/api/meta?mode=manager').json()[0]['source'] == 'QA Test Dataset'
    result = client.post('/api/analysis', json={'squad': demo(client), 'mode': 'manager'}).json()
    assert result['components']['meta_compatibility'] == 100


def test_community_snapshot_excludes_email_and_favorites_are_idempotent(client):
    sign_up(client)
    team_id = client.post('/api/squads', json=demo(client)).json()['id']
    add = client.post(
        '/api/community', json={'title': 'Mẫu A/B', 'body': 'Tôi đã thử một cấu hình.', 'squad_id': team_id}
    )
    post_id = add.json()['id']
    for _ in range(2):
        assert client.put(f'/api/community/{post_id}/favorite').status_code == 204
    assert client.get('/api/community').json()[0]['favorites'] == 1
    assert 'email' not in client.get(f'/api/community/{post_id}/tactics').json()
    assert client.delete(f'/api/community/{post_id}/favorite').status_code == 204


def test_vision_is_optional_and_never_saves_unconfirmed_results(monkeypatch, client):
    sign_up(client)
    assert client.post('/api/coach/vision', files={'file': ('test.png', b'test', 'image/png')}).status_code == 503
    monkeypatch.setattr(
        client.app.state, 'settings', replace(client.app.state.settings, openai_key='test-double-only')
    )
    monkeypatch.setattr(
        intelligence,
        'read_roster',
        lambda _settings, _image: [VisibleCard(name='Adrián Vega', season='DEMO-26', position='ST')],
    )
    result = client.post('/api/coach/vision', files={'file': ('test.png', b'test', 'image/png')}).json()
    assert result['requires_confirmation'] and len(result['items'][0]['matches']) == 1
    assert not client.get('/api/squads').json()


def test_database_persists_after_app_restart(tmp_path: Path):
    settings = Settings(database_url=f'sqlite:///{(tmp_path / "test.db").as_posix()}')
    with TestClient(create_app(settings)) as client:
        sign_up(client)
        team = client.post('/api/squads', json=demo(client)).json()
    with TestClient(create_app(settings)) as client:
        assert (
            client.post(
                '/api/auth/login', json={'email': 'analyst@example.test', 'password': ' qa-password demo '}
            ).status_code
            == 200
        )
        assert client.get(f'/api/squads/{team["id"]}').json()['name'] == team['name']
