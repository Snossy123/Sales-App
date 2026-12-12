
export function getErrorMessage(error: unknown): string {
    const err = error as {
        response?: {
            data?: {
                message?: string
            }
        }
        message?: string
    } | null

    return (
        err?.response?.data?.message ||
        err?.message ||
        'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى'
    )
}