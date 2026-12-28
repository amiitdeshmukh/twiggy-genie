"""Domain exceptions translated to consistent HTTP JSON errors by the API layer."""


class DomainError(Exception):
    def __init__(self, status_code: int, code: str, message: str):
        """Store HTTP status, machine error code and human-readable message."""
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message

    def to_payload(self) -> dict[str, dict[str, str]]:
        """Serialize the error into the API's standard JSON error envelope."""
        return {"error": {"code": self.code, "message": self.message}}


class UnauthorizedError(DomainError):
    def __init__(self, message: str):
        """Create an HTTP 401 unauthorized domain error."""
        super().__init__(401, "unauthorized", message)


class NotFoundError(DomainError):
    def __init__(self, message: str):
        """Create an HTTP 404 not-found domain error."""
        super().__init__(404, "not_found", message)


class ConflictError(DomainError):
    def __init__(self, code: str, message: str):
        """Create an HTTP 409 conflict domain error."""
        super().__init__(409, code, message)


class BusinessRuleError(DomainError):
    def __init__(self, code: str, message: str):
        """Create an HTTP 422 business-rule validation error."""
        super().__init__(422, code, message)


class RateLimitError(DomainError):
    def __init__(self, message: str):
        """Create an HTTP 429 rate-limit exceeded error."""
        super().__init__(429, "rate_limited", message)
