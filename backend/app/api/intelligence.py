from contextlib import contextmanager

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from app.api.auth import Db, SignedIn, Viewer
from app.engine.recommendation import interpret, rule_report
from app.models import AIRecommendation, OptimizationRun, Player, PlayerCard
from app.providers.catalog import search_key
from app.providers.openai_service import OpenAIError, choose_focus, read_roster
from app.schemas import AnalysisRequest, CoachRequest, OptimizeRequest
from app.services.analysis import analyze, context, optimize

router = APIRouter(tags=['Tactical Intelligence'])


@contextmanager
def compute(request):
    slots = request.app.state.compute
    if not slots.acquire(blocking=False):
        raise HTTPException(429, 'Bộ phân tích đang bận. Thử lại sau vài giây.')
    try:
        yield
    finally:
        slots.release()


@router.post('/analysis')
def analysis(payload: AnalysisRequest, db: Db):
    return analyze(payload, context(db, payload))


@router.post('/optimizer')
def optimizer(payload: OptimizeRequest, request: Request, db: Db, user: Viewer):
    with compute(request):
        result = optimize(db, payload, context(db, payload))
    if user:
        db.add(
            OptimizationRun(
                user_id=user.id, mode=payload.mode, input=payload.model_dump(mode='json'), result=result
            )
        )
        db.commit()
    return result


@router.post('/coach')
def coach(payload: CoachRequest, request: Request, db: Db, user: Viewer):
    intent = interpret(payload.question)
    data = context(db, payload)
    with compute(request):
        result = rule_report(payload, analyze(payload, data), optimize(db, payload, data, intent), intent['focus'])
    settings = request.app.state.settings
    if payload.use_llm:
        if not user or not settings.openai_key:
            result['llm_status'] = 'LLM cần đăng nhập và API key trên máy chủ. Đã dùng bộ quy tắc.'
        else:
            try:
                focus = choose_focus(settings, payload.question, result)
                if focus:
                    result['focus'] = focus
                    result['source'] = 'rules+openai'
            except (OpenAIError, ValueError):
                result['llm_status'] = 'LLM tạm thời không trả kết quả. Đã dùng bộ quy tắc.'
    if user:
        db.add(AIRecommendation(user_id=user.id, mode=payload.mode, question=payload.question, result=result))
        db.commit()
    return result


@router.get('/coach/history')
def history(db: Db, user: SignedIn):
    rows = db.scalars(
        select(AIRecommendation)
        .where(AIRecommendation.user_id == user.id)
        .order_by(AIRecommendation.id.desc())
        .limit(12)
    )
    return [
        dict(id=row.id, question=row.question, mode=row.mode, result=row.result, created_at=row.created_at)
        for row in rows
    ]


@router.post('/coach/vision')
async def vision(request: Request, db: Db, user: SignedIn, file: UploadFile = File(...)):
    settings = request.app.state.settings
    if not settings.openai_key:
        raise HTTPException(503, 'Nhận diện ảnh cần OPENAI_API_KEY trên máy chủ.')
    content = await file.read(5_000_001)
    if len(content) > 5_000_000:
        raise HTTPException(413, 'Ảnh tối đa 5 MB.')
    try:
        with compute(request):
            rows = await run_in_threadpool(read_roster, settings, content)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    except OpenAIError as exc:
        raise HTTPException(502, 'Dịch vụ nhận diện chưa trả kết quả. Bạn có thể chọn thẻ thủ công.') from exc
    candidates = []
    for row in rows:
        query = select(PlayerCard).join(Player).where(Player.search_name == search_key(row.name or ''))
        if row.season:
            query = query.where(PlayerCard.season_code == row.season.upper().strip())
        matches = [
            dict(card_id=card.id, name=card.player.name, season=card.season_code)
            for card in db.scalars(query.order_by(PlayerCard.id).limit(10))
        ]
        candidates.append({**row.model_dump(), 'matches': matches})
    return dict(items=candidates, requires_confirmation=True)
