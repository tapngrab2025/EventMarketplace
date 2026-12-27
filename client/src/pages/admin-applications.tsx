import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Send,
  Loader2,
  MailCheck,
  MoreHorizontal,
  RotateCcw,
  Search,
  Store,
  Building2,
  type LucideIcon,
} from "lucide-react";
import type { User, VendorApplication } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/components/public/FormField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

type Account = Pick<User, "id" | "username" | "email" | "role" | "status">;
type Application = Omit<VendorApplication, "createdAt"> & {
  createdAt: string | null;
  eventName: string | null;
  account: Account | null;
  /** The latest set-up link emailed for this application, if any. */
  invite: { createdAt: string | null; expiresAt: string; usedAt: string | null; role: GrantRole | null } | null;
};
type GrantResult = { account: Account | null; invited: boolean; emailSent: boolean };
type Status = VendorApplication["status"];
type GrantRole = "vendor" | "organizer";

const QUERY_KEY = ["/api/vendor-applications"];

const STATUS_LABEL: Record<Status, string> = {
  new: "New",
  contacted: "Contacted",
  approved: "Approved",
  declined: "Declined",
};

const CATEGORY_LABEL: Record<VendorApplication["category"], string> = {
  books: "Books",
  food: "Food and drink",
  craft: "Craft and gifts",
  tech: "Tech",
  other: "Something else",
};

const ROLE_LABEL: Record<User["role"], string> = {
  admin: "Admin",
  organizer: "Organiser",
  vendor: "Vendor",
  customer: "Customer",
};

/** Admin: stall applications from the Sell with us page, and granting vendor/organiser access. */
export default function AdminApplications() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"open" | "all" | Status>("open");
  const [grant, setGrant] = useState<{ application: Application; role: GrantRole } | null>(null);

  const { data: applications = [], isLoading, isError } = useQuery<Application[]>({ queryKey: QUERY_KEY });

  const onError = (error: Error) =>
    toast({ title: "Something went wrong", description: apiErrorMessage(error, "Please try again."), variant: "destructive" });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: Exclude<Status, "approved"> }) =>
      (await apiRequest("PATCH", `/api/vendor-applications/${id}/status`, { status })).json(),
    onSuccess: (_data, { status }) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast({ title: `Marked as ${STATUS_LABEL[status].toLowerCase()}` });
    },
    onError,
  });

  const grantAccess = useMutation({
    mutationFn: async ({ id, role }: { id: number; role: GrantRole }) =>
      (await apiRequest("POST", `/api/vendor-applications/${id}/grant`, { role })).json() as Promise<GrantResult>,
    onSuccess: ({ account, invited, emailSent }, { id }) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
      const email = applications.find((a) => a.id === id)?.email ?? "the applicant";
      if (invited && !emailSent) {
        toast({
          title: "Approved, but the email didn’t send",
          description: "Use “Resend set-up link” to try again.",
          variant: "destructive",
        });
      } else if (invited) {
        toast({ title: "Invite sent", description: `${email} has a link to set up their account.` });
      } else if (account) {
        toast({
          title: "Access granted",
          description: `${account.username} is now a ${ROLE_LABEL[account.role].toLowerCase()}.${emailSent ? " We’ve emailed them." : ""}`,
        });
      }
      setGrant(null);
    },
    onError: (error: Error) => {
      setGrant(null);
      onError(error);
    },
  });

  const resendInvite = useMutation({
    mutationFn: async ({ id, role }: { id: number; role: GrantRole }) =>
      (await apiRequest("POST", `/api/vendor-applications/${id}/resend-invite`, { role })).json(),
    onSuccess: (_d, { id }) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast({ title: "New set-up link sent", description: applications.find((a) => a.id === id)?.email });
    },
    onError,
  });

  const counts = useMemo(() => {
    const c: Record<Status, number> = { new: 0, contacted: 0, approved: 0, declined: 0 };
    applications.forEach((a) => c[a.status]++);
    return c;
  }, [applications]);

  const q = search.trim().toLowerCase();
  const visible = applications.filter(
    (a) =>
      (statusFilter === "all" ||
        (statusFilter === "open" ? a.status === "new" || a.status === "contacted" : a.status === statusFilter)) &&
      (!q ||
        [a.name, a.businessName, a.email, a.phone, a.eventName, a.account?.username]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q))),
  );

  return (
    <section className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="New" value={counts.new} detail="Waiting for a first reply" icon={Inbox} />
        <SummaryCard title="Contacted" value={counts.contacted} detail="In conversation" icon={MailCheck} />
        <SummaryCard title="Approved" value={counts.approved} detail="Access granted" icon={CheckCircle2} />
        <SummaryCard title="Declined" value={counts.declined} detail="Not going ahead" icon={Ban} />
      </div>

      <section className="overflow-hidden rounded-lg border border-[#e4e1da] bg-white shadow-sm">
        <div className="px-5 pb-4 pt-5">
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.08em] text-[#6e6a63]">
            <ClipboardList className="h-[15px] w-[15px]" />
            Stall applications
          </div>
          <p className="mt-1 text-sm text-[#86827a]">
            Requests from the Sell with us page. Grant access to give the applicant’s account the vendor or organiser
            dashboard. Roles can also be changed in <Link href="/users" className="font-semibold text-[#111936] underline">User Management</Link>.
          </p>
        </div>

        <div className="flex flex-col gap-3 border-b border-[#e4e1da] px-5 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-[320px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#86827a]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, business, email or event"
              aria-label="Search applications"
              className="h-10 rounded-lg border-[#dedbd3] pl-10 text-sm shadow-none focus-visible:ring-[#111936]/20"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
            <SelectTrigger
              aria-label="Filter by status"
              className="h-10 min-w-[180px] rounded-lg border-[#dedbd3] text-sm font-medium text-[#29324a] shadow-none focus:ring-[#111936]/20 sm:w-auto"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="open">Status: Open (new and contacted)</SelectItem>
              <SelectItem value="all">Status: All</SelectItem>
              <SelectItem value="new">Status: New</SelectItem>
              <SelectItem value="contacted">Status: Contacted</SelectItem>
              <SelectItem value="approved">Status: Approved</SelectItem>
              <SelectItem value="declined">Status: Declined</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-[#e4e1da] hover:bg-transparent">
              <TableHead className="h-[58px] min-w-[240px] px-5 text-[15px] font-semibold text-[#3a3a3a]">Applicant</TableHead>
              <TableHead className="h-[58px] min-w-[200px] text-[15px] font-semibold text-[#3a3a3a]">Selling</TableHead>
              <TableHead className="h-[58px] min-w-[200px] text-[15px] font-semibold text-[#3a3a3a]">Account</TableHead>
              <TableHead className="h-[58px] text-[15px] font-semibold text-[#3a3a3a]">Status</TableHead>
              <TableHead className="h-[58px] w-[68px] text-right text-[15px] font-semibold text-[#3a3a3a]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="h-36 text-center">
                  <div className="flex items-center justify-center gap-3 text-sm font-semibold text-[#5f636d]">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading applications
                  </div>
                </TableCell>
              </TableRow>
            ) : isError || visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-36 text-center">
                  <p className="text-sm font-bold text-[#2f3137]">
                    {isError ? "Couldn’t load applications" : applications.length ? "No applications match" : "No applications yet"}
                  </p>
                  <p className="mt-1 text-sm text-[#86827a]">
                    {isError
                      ? "Refresh the page to try again."
                      : applications.length
                        ? "Try a different search or status."
                        : "New requests from the Sell with us page appear here."}
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              visible.map((a) => (
                <TableRow key={a.id} className="border-[#e4e1da] align-top hover:bg-[#fafafa]">
                  <TableCell className="px-5 py-4">
                    <p className="text-[15px] font-semibold text-[#2f3137]">{a.name}</p>
                    <p className="mt-1 text-[13px] text-[#5f636d]">
                      <a className="underline" href={`mailto:${a.email}`}>{a.email}</a> · {a.phone}
                    </p>
                    <p className="mt-1 text-[13px] text-[#86827a]">Sent {formatDate(a.createdAt)}</p>
                  </TableCell>
                  <TableCell className="py-4">
                    <p className="text-[15px] font-semibold text-[#2f3137]">{a.businessName}</p>
                    <p className="mt-1 text-[13px] text-[#5f636d]">
                      {CATEGORY_LABEL[a.category]} · {a.eventName ?? "Any event"}
                    </p>
                    {a.note && (
                      <p className="mt-1 max-w-[320px] whitespace-pre-line text-[13px] text-[#86827a]">“{a.note}”</p>
                    )}
                  </TableCell>
                  <TableCell className="py-4">
                    {a.account ? (
                      <>
                        <p className="text-[15px] font-semibold text-[#2f3137]">{a.account.username}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Badge variant="outline" className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", roleBadge(a.account.role))}>
                            {ROLE_LABEL[a.account.role]}
                          </Badge>
                          {a.account.status === "inactive" && (
                            <Badge variant="outline" className="rounded-md border-[#fecaca] bg-[#fff1f2] px-2 py-0.5 text-xs font-semibold text-[#be123c]">
                              Inactive
                            </Badge>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-[15px] font-semibold text-[#86827a]">No account yet</p>
                        <p className="mt-1 max-w-[230px] text-[13px] text-[#86827a]">{inviteNote(a)}</p>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="py-4">
                    <Badge variant="outline" className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", statusBadge(a.status))}>
                      {STATUS_LABEL[a.status]}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-5 py-4 text-right">
                    <RowActions
                      application={a}
                      busy={setStatus.isPending || grantAccess.isPending || resendInvite.isPending}
                      onGrant={(role) => setGrant({ application: a, role })}
                      onResend={(role) => resendInvite.mutate({ id: a.id, role })}
                      onStatus={(status) => setStatus.mutate({ id: a.id, status })}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>

      <AlertDialog open={!!grant} onOpenChange={(open) => !open && !grantAccess.isPending && setGrant(null)}>
        <AlertDialogContent>
          {grant && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Grant {ROLE_LABEL[grant.role].toLowerCase()} access?</AlertDialogTitle>
                <AlertDialogDescription>
                  {grant.application.account ? (
                    <>
                      {grant.application.account.username} ({grant.application.account.email}) changes from{" "}
                      {ROLE_LABEL[grant.application.account.role].toLowerCase()} to{" "}
                      {ROLE_LABEL[grant.role].toLowerCase()} and gets the{" "}
                      {grant.role === "vendor" ? "vendor" : "organiser"} dashboard. We’ll email them to say so. The
                      application is marked approved. You can change the role back in User Management.
                    </>
                  ) : (
                    <>
                      No account uses {grant.application.email} yet. We’ll email them a link to set up a{" "}
                      {ROLE_LABEL[grant.role].toLowerCase()} account; it works once, for 72 hours. The application is
                      marked approved.
                    </>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={grantAccess.isPending}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-[#111936] hover:bg-[#172242]"
                  disabled={grantAccess.isPending}
                  onClick={(e) => {
                    e.preventDefault();
                    grantAccess.mutate({ id: grant.application.id, role: grant.role });
                  }}
                >
                  {grantAccess.isPending
                    ? "Granting…"
                    : grant.application.account
                      ? `Grant ${ROLE_LABEL[grant.role].toLowerCase()} access`
                      : "Approve and send invite"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function RowActions({
  application: a,
  busy,
  onGrant,
  onResend,
  onStatus,
}: {
  application: Application;
  busy: boolean;
  onGrant: (role: GrantRole) => void;
  onResend: (role: GrantRole) => void;
  onStatus: (status: Exclude<Status, "approved">) => void;
}) {
  const account = a.account;
  // Without an account, granting sends an invite; once approved, use "Resend set-up link" instead.
  const canGrant = (role: GrantRole) =>
    account
      ? account.role !== "admin" && !(a.status === "approved" && account.role === role)
      : a.status !== "approved";
  const awaitingSetUp = !account && a.status === "approved";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8 rounded-lg border-[#dedbd3]"
          aria-label={`Actions for ${a.businessName}`}
          disabled={busy}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>{account ? "Grant access" : "Approve and invite"}</DropdownMenuLabel>
        <DropdownMenuItem disabled={!canGrant("vendor")} onSelect={() => onGrant("vendor")}>
          <Store className="h-4 w-4" /> {account ? "Grant vendor access" : "Invite as vendor"}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!canGrant("organizer")} onSelect={() => onGrant("organizer")}>
          <Building2 className="h-4 w-4" /> {account ? "Grant organiser access" : "Invite as organiser"}
        </DropdownMenuItem>
        {awaitingSetUp && (
          <DropdownMenuItem onSelect={() => onResend(a.invite?.role ?? "vendor")}>
            <Send className="h-4 w-4" /> Resend set-up link
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {a.status !== "contacted" && a.status !== "approved" && (
          <DropdownMenuItem onSelect={() => onStatus("contacted")}>
            <MailCheck className="h-4 w-4" /> Mark contacted
          </DropdownMenuItem>
        )}
        {a.status !== "declined" && a.status !== "approved" && (
          <DropdownMenuItem onSelect={() => onStatus("declined")}>
            <Ban className="h-4 w-4" /> Decline
          </DropdownMenuItem>
        )}
        {(a.status === "declined" || a.status === "contacted") && (
          <DropdownMenuItem onSelect={() => onStatus("new")}>
            <RotateCcw className="h-4 w-4" /> Move back to new
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SummaryCard({ title, value, detail, icon: Icon }: { title: string; value: number; detail: string; icon: LucideIcon }) {
  return (
    <article className="rounded-lg border border-[#e4e1da] bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm font-medium text-[#75716a]">{title}</p>
        <Icon className="h-[18px] w-[18px] text-[#454545]" />
      </div>
      <p className="mt-4 text-[34px] font-bold leading-none text-[#111936]">{value}</p>
      <p className="mt-4 text-sm text-[#86827a]">{detail}</p>
    </article>
  );
}

/** What's happening with the set-up link for an applicant who has no account yet. */
function inviteNote(a: Application) {
  if (a.status !== "approved") return "Approving emails them a link to set up their account.";
  const invite = a.invite;
  if (!invite) return "Approved, but no set-up link was sent. Use “Resend set-up link”.";
  if (new Date(invite.expiresAt) < new Date()) {
    return `Set-up link expired ${formatDate(invite.expiresAt)}. Use “Resend set-up link”.`;
  }
  return `Set-up link sent ${formatDate(invite.createdAt)}, works until ${formatDate(invite.expiresAt)}.`;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function statusBadge(status: Status) {
  switch (status) {
    case "new":
      return "border-[#fde68a] bg-[#fffbeb] text-[#b45309]";
    case "contacted":
      return "border-[#bfdbfe] bg-[#eff6ff] text-[#2563eb]";
    case "approved":
      return "border-[#acefca] bg-[#effdf4] text-[#14804a]";
    default:
      return "border-[#e4e1da] bg-[#f8f8f6] text-[#5f636d]";
  }
}

function roleBadge(role: User["role"]) {
  switch (role) {
    case "admin":
      return "border-[#fecaca] bg-[#fff1f2] text-[#be123c]";
    case "organizer":
      return "border-[#bfdbfe] bg-[#eff6ff] text-[#2563eb]";
    case "vendor":
      return "border-[#acefca] bg-[#effdf4] text-[#14804a]";
    default:
      return "border-[#e4e1da] bg-[#f8f8f6] text-[#5f636d]";
  }
}
