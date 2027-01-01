import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import toast from "react-hot-toast";

function Header() {
  const { isAuthenticated, user, hasPermission, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out");
  };

  return (
    <header className="pt-[var(--safe-top)] border-b border-slate-200 bg-white dark:border-white/10 dark:bg-ocean-900">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link to="/" className="text-xl font-bold text-slate-900 dark:text-white">
          FinDiary
        </Link>

        <nav className="flex items-center gap-4">
          {isAuthenticated ? (
            <>
              <Link to="/dashboard" className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
                Dashboard
              </Link>

              <Link to="/invites" className="hidden text-sm sm:inline text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
                Invites
              </Link>

              {hasPermission("user.read") && (
                <div className="relative group">
                  <button className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
                    Admin
                  </button>
                  <div className="absolute right-0 z-10 mt-1 hidden w-48 rounded-md bg-white py-1 dark:bg-slate-800 shadow-lg ring-1 ring-black ring-opacity-5 group-hover:block">
                    <Link
                      to="/admin/users"
                      className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      Users
                    </Link>
                    {hasPermission("role.read") && (
                      <Link
                        to="/admin/roles"
                        className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        Roles
                      </Link>
                    )}
                    {hasPermission("permission.read") && (
                      <Link
                        to="/admin/permissions"
                        className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        Permissions
                      </Link>
                    )}
                    {hasPermission("admin.settings.read") && (
                      <Link
                        to="/admin/settings"
                        className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                      >
                        Settings
                      </Link>
                    )}
                  </div>
                </div>
              )}

              <span className="hidden text-sm text-slate-500 sm:inline dark:text-slate-400">{user?.name}</span>
              <button
                onClick={handleLogout}
                className="rounded-md bg-slate-100 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/20"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="text-sm text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export default Header;
