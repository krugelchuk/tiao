class ApiError(Exception):
    """Ошибка, которую видит пользователь: HTTP-статус и понятный текст на русском."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message
