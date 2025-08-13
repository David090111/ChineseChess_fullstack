import { Link } from "react-router-dom";
import useAuth from "../auth/useAuth";
import { LogOut, LogIn, UserPlus, Crown } from "lucide-react";

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <nav className="w-full fixed top-0 left-0 z-50 backdrop-blur-md border-b border-white/20 bg-gradient-to-r from-rose-500 via-purple-500 to-indigo-500 shadow-lg">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
        {/* Logo */}
        <Link
          to="/"
          className="font-extrabold text-lg sm:text-xl flex items-center gap-2 text-white hover:text-yellow-300 transition"
        >
          <Crown className="h-5 w-5 text-yellow-300" />
          Xiangqi
        </Link>

        {/* Right side */}
        <div className="flex items-center gap-4">
          {user ? (
            <>
              <span className="text-sm text-white hidden sm:inline">
                Hi,{" "}
                <span className="font-semibold text-yellow-200">
                  {user.name}
                </span>
              </span>
              <button
                onClick={logout}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/20 text-white text-sm font-medium hover:bg-white/30 active:scale-[0.97] transition"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/20 text-white text-sm font-medium hover:bg-white/30 active:scale-[0.97] transition"
              >
                <LogIn className="h-4 w-4" />
                Login
              </Link>
              <Link
                to="/register"
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-yellow-300 text-gray-900 text-sm font-medium hover:bg-yellow-400 active:scale-[0.97] transition"
              >
                <UserPlus className="h-4 w-4" />
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
