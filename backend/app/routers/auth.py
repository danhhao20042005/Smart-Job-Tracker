from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from fastapi.security import OAuth2PasswordRequestForm
from app.core.limiter import limiter
from app.database import get_db
from app.models import User, AuthProvider
from app.schemas import UserRegister, Token, UserOut
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    oauth2_scheme,  # Import oauth2_scheme để kích hoạt nút Authorize
    get_current_user
)

# Chỉ khai báo 1 instance router duy nhất
router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def register(request: Request, user_in: UserRegister, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(User).where(User.email == user_in.email))
    existing_user = result.scalars().first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email đã được sử dụng."
        )

    new_user = User(
        email=user_in.email,
        password_hash=hash_password(user_in.password),
        full_name=user_in.full_name,
        provider=AuthProvider.LOCAL
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return new_user


# API Login tương thích chuẩn OAuth2 của Swagger UI (Form Data: username + password)
@router.post("/login", response_model=Token)
@limiter.limit("10/minute")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db)
):
    # Trong OAuth2PasswordRequestForm, trường email tương ứng với form_data.username
    result = await db.execute(select(User).where(User.email == form_data.username))
    user = result.scalars().first()
    
    if not user or not user.password_hash or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác."
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserOut.model_validate(user)
    )


# API yêu cầu xác thực - giữ route này để Swagger hiển thị icon ổ khóa
@router.get("/me", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user