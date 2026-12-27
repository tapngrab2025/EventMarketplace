import { useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";
import { Redirect, Route } from "wouter";

export function ProtectedRoute({
  path,
  component: Component,
  roles,
}: {
  path: string;
  component: () => React.JSX.Element;
  roles?: string[];
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Route path={path}>
        <div className="flex items-center justify-center min-h-screen">
          <Loader2 className="h-8 w-8 animate-spin text-border" />
        </div>
      </Route>
    );
  }

  if (!user || (roles && !roles.includes(user.role))) {
    return (
      <Route path={path}>
        {/* After logging in, come back to the page that asked for it. */}
        <Redirect to={!user ? `/login?next=${encodeURIComponent(window.location.pathname)}` : "/"} />
      </Route>
    );
  }

  return <Route path={path} component={Component} />;
}