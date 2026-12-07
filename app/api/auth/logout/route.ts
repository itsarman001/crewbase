import { apiSuccess } from "@/lib/api-response";
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from "@/lib/auth";


export async function POST() {
  const response = apiSuccess({ message: "User logged out successfully" }, 200);
  response.cookies.set(AUTH_COOKIE_NAME, "", getAuthCookieOptions(0));

  return response;
}
