from datetime import date
from math import isclose
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from app.engine.weights import FEATURES

Mode = Literal['manager', 'manual']
ID = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60, pattern=r'^[A-Za-z0-9_-]+$')
]
Text60 = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
Budget = Annotated[int, Field(ge=0, le=9_000_000_000_000_000)]
Role = Literal['balanced', 'stay', 'overlap', 'press', 'run', 'target', 'wide', 'tuck', 'support', 'cover', 'free']
Build = Literal['balanced', 'short', 'long', 'quick']


class Input(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)


class Credentials(Input):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=False)
    email: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=5, max_length=240, pattern=r'^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$'
        ),
    ]
    password: Annotated[str, Field(min_length=10, max_length=256)]

    @field_validator('email')
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return value.casefold()


class Register(Credentials):
    display_name: Text60


class Member(Input):
    slot: ID
    card_id: int = Field(ge=1)
    upgrade: int = Field(default=1, ge=1, le=13)
    level: int = Field(default=1, ge=1, le=30)
    locked: bool = False


class SquadInput(Input):
    name: str = Field(default='Đội hình của tôi', min_length=1, max_length=80)
    formation_id: ID
    color_id: ID | None = None
    salary_cap: int = Field(default=310, ge=1, le=999)
    budget: Budget | None = None
    members: list[Member] = Field(default_factory=list, max_length=18)

    @model_validator(mode='after')
    def unique_members(self):
        if len({member.slot for member in self.members}) != len(self.members):
            raise ValueError('Một vị trí chỉ được chọn một cầu thủ.')
        if len({member.card_id for member in self.members}) != len(self.members):
            raise ValueError('Không thể dùng cùng một thẻ hai lần.')
        return self


class SquadUpdate(SquadInput):
    revision: int = Field(ge=1)


class Individual(Input):
    role: Role = 'balanced'
    skills: list[ID] = Field(default_factory=list, max_length=3)

    @field_validator('skills')
    @classmethod
    def unique_skills(cls, value):
        if len(value) != len(set(value)):
            raise ValueError('HLV kỹ năng bị trùng.')
        return value


class Tactics(Input):
    style: Literal['balanced', 'possession', 'counter', 'wide', 'direct', 'defensive', 'high-press'] = 'balanced'
    defense: Literal['balanced', 'drop', 'after-error', 'after-loss', 'constant'] = 'balanced'
    defense_width: int = Field(default=50, ge=0, le=100)
    depth: int = Field(default=50, ge=0, le=100)
    build_up: Build = 'balanced'
    chance_creation: Build = 'balanced'
    attack_width: int = Field(default=50, ge=0, le=100)
    players_in_box: int = Field(default=5, ge=1, le=10)
    corners: int = Field(default=2, ge=1, le=5)
    free_kicks: int = Field(default=2, ge=1, le=5)
    pressing: int = Field(default=45, ge=0, le=100)
    transition: int = Field(default=50, ge=0, le=100)
    coach_id: ID | None = None
    individual: dict[ID, Individual] = Field(default_factory=dict, max_length=11)


class SaveTactics(Input):
    gameplay_id: ID
    revision: int = Field(ge=1)
    tactics: Tactics


class AnalysisRequest(Input):
    mode: Mode
    gameplay_id: ID = 'vn-2026-11'
    squad: SquadInput
    tactics: Tactics = Field(default_factory=Tactics)


class OptimizeRequest(AnalysisRequest):
    pool: list[Annotated[int, Field(ge=1)]] | None = Field(default=None, max_length=32)
    formation_ids: list[ID] | None = Field(default=None, max_length=14)
    require_team_color: bool = False


class CoachRequest(OptimizeRequest):
    question: str = Field(min_length=1, max_length=800)
    use_llm: bool = False


class MatchInput(Input):
    squad_id: int | None = Field(default=None, ge=1)
    mode: Mode
    played_on: date
    gameplay_id: ID = 'vn-2026-11'
    formation_id: ID
    tactic_version: Text60
    rank: str = Field(default='', max_length=50)
    experiment: str = Field(default='', max_length=70)
    variant: Literal['A', 'B'] | None = None
    goals_for: int = Field(ge=0, le=99)
    goals_against: int = Field(ge=0, le=99)
    shots: int | None = Field(default=None, ge=0, le=250)
    on_target: int | None = Field(default=None, ge=0, le=250)
    possession: float | None = Field(default=None, ge=0, le=100)
    pass_accuracy: float | None = Field(default=None, ge=0, le=100)
    scorers: str = Field(default='', max_length=300)
    defensive_errors: str = Field(default='', max_length=500)
    note: str = Field(default='', max_length=1200)

    @model_validator(mode='after')
    def relevant_fields(self):
        if bool(self.experiment) != bool(self.variant):
            raise ValueError('Bài thử A/B cần tên và phiên bản.')
        if self.on_target is not None and (self.shots is None or self.on_target > self.shots):
            raise ValueError('Cú sút trúng đích cần nhỏ hơn hoặc bằng số cú sút.')
        if self.shots is not None and self.goals_for > self.shots:
            raise ValueError('Cú sút cần lớn hơn hoặc bằng số bàn ghi. Để trống số cú sút nếu có phản lưới.')
        return self


class MetaInput(Input):
    gameplay_id: ID
    mode: Mode
    formation_id: ID
    observed_on: date
    source: str = Field(min_length=5, max_length=240)
    rank: str = Field(min_length=1, max_length=50)
    matches: int = Field(gt=0, le=10_000_000)
    usage_pct: float = Field(ge=0, le=100)
    status: Literal['demo', 'unverified', 'verified'] = 'unverified'
    note: str = Field(default='', max_length=300)


class WeightInput(Input):
    weights: dict[str, Annotated[float, Field(gt=0, le=1)]] = Field(min_length=1, max_length=30)

    @field_validator('weights')
    @classmethod
    def valid_weights(cls, value):
        if set(value) - FEATURES or not isclose(sum(value.values()), 1, rel_tol=0, abs_tol=0.000001):
            raise ValueError('Các chỉ số phải hợp lệ và tổng trọng số phải bằng 1.')
        return value


class PostInput(Input):
    title: str = Field(min_length=3, max_length=100)
    body: str = Field(min_length=3, max_length=1200)
    squad_id: int | None = Field(default=None, ge=1)
