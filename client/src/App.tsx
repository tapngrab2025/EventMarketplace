import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/hooks/use-auth";
import { ProtectedRoute } from "./lib/protected-route";
import NotFound from "@/pages/not-found";
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, SetUpAccountPage } from "@/pages/auth";
import HomePage from "@/pages/home-page";
import VendorDashboard from "@/pages/vendor-dashboard";
import VendorEventNew from "./pages/vendor/events/new";
import VendorEventEdit from "./pages/vendor/events/[id]/edit";
import VendorStallNew from "./pages/vendor/stalls/new/[eventId]";
import VendorStallEdit from "./pages/vendor/stalls/[id]/edit";
import VendorProductNew from "./pages/vendor/products/new/[stallId]";
import VendorProductEdit from "./pages/vendor/products/[id]/edit";
import AdminDashboard from "@/pages/admin-dashboard";
import OrganizerDashboard from "@/pages/organizer-dashboard";
import { VendorLayout } from "./components/layouts/VendorLayout";
import { AdminLayout } from "./components/layouts/AdminLayout";
import { DefaultLayout } from "./components/layouts/DefaultLayout";
import { OrganizerLayout } from "./components/layouts/OrganizerLayout";
import AdminUsersDashboard from "./pages/admin-users";
import EventDetailsPage from "./pages/event/[id]";
import ThankYouPage from "./pages/payment/thank-you/[id]";
import PaymentCancelPage from "./pages/payment/cancel/[id]";
// import ProductPage from "./pages/product-page";
import ProductDetails from "@/pages/products/[id]";
import ProductsListing from "@/pages/products-listing";
import EventsListing from "@/pages/events-listing";
import CartPage from "@/pages/cart-page";
import AccountPage from "@/pages/account-page";
import VendorsPage from "@/pages/vendors-page";
import PricingPage from "@/pages/pricing-page";
import HelpPage from "@/pages/help-page";
import ContactPage from "@/pages/contact-page";
import AboutPage from "@/pages/about-page";
import TermsPage from "@/pages/terms-page";
import PrivacyPage from "@/pages/privacy-page";
import CheckoutPage from "@/pages/checkout-page";
import AdminArchives from "./pages/admin-archives";
import AdminApplications from "./pages/admin-applications";
import FeaturedProductManager from "./components/admin/FeaturedProductManager";

function Router() {
  return (
    <Switch>
      <Route path="/" component={
        () => (
          <DefaultLayout transparentHeader>
            <HomePage />
          </DefaultLayout>
        )
      } />
      <Route path="/vendors" component={
        () => (
          <DefaultLayout>
            <VendorsPage />
          </DefaultLayout>
        )
      } />
      <Route path="/pricing" component={
        () => (
          <DefaultLayout>
            <PricingPage />
          </DefaultLayout>
        )
      } />
      <Route path="/help" component={
        () => (
          <DefaultLayout>
            <HelpPage />
          </DefaultLayout>
        )
      } />
      <Route path="/contact" component={
        () => (
          <DefaultLayout>
            <ContactPage />
          </DefaultLayout>
        )
      } />
      <Route path="/about" component={
        () => (
          <DefaultLayout>
            <AboutPage />
          </DefaultLayout>
        )
      } />
      <Route path="/terms" component={
        () => (
          <DefaultLayout>
            <TermsPage />
          </DefaultLayout>
        )
      } />
      <Route path="/privacy" component={
        () => (
          <DefaultLayout>
            <PrivacyPage />
          </DefaultLayout>
        )
      } />
      <Route path="/cart" component={
        () => (
          <DefaultLayout newsletter={false}>
            <CartPage />
          </DefaultLayout>
        )
      } />
      <Route path="/checkout" component={
        () => (
          <DefaultLayout newsletter={false}>
            <CheckoutPage />
          </DefaultLayout>
        )
      } />
      {/* /auth is the old login address; links and redirects still point at it. */}
      <Route path="/auth" component={
        () => (
          <DefaultLayout newsletter={false}>
            <LoginPage />
          </DefaultLayout>
        )
      } />
      <Route path="/login" component={
        () => (
          <DefaultLayout newsletter={false}>
            <LoginPage />
          </DefaultLayout>
        )
      } />
      <Route path="/register" component={
        () => (
          <DefaultLayout newsletter={false}>
            <RegisterPage />
          </DefaultLayout>
        )
      } />
      <Route path="/forgot-password" component={
        () => (
          <DefaultLayout newsletter={false}>
            <ForgotPasswordPage />
          </DefaultLayout>
        )
      } />
      <Route path="/reset-password" component={
        () => (
          <DefaultLayout newsletter={false}>
            <ResetPasswordPage />
          </DefaultLayout>
        )
      } />
      <Route path="/set-up-account" component={
        () => (
          <DefaultLayout newsletter={false}>
            <SetUpAccountPage />
          </DefaultLayout>
        )
      } />
      <Route path="/products" component={
        () => (
          <DefaultLayout>
            <ProductsListing />
          </DefaultLayout>
        )
      } />
      <Route path="/products/:id" component={
        () => (
          <DefaultLayout>
            {/* <ProductPage /> */}
            <ProductDetails />
          </DefaultLayout>
        )
      } />
      <Route path="/events" component={
        () => (
          <DefaultLayout>
            <EventsListing />
          </DefaultLayout>
        )
      } />
      <Route path="/event/:id" component={
        () => (
          <DefaultLayout>
            <EventDetailsPage />
          </DefaultLayout>
        )
      } />
      <Route path="/event/city/:city" component={
        ({ params }: { params: { city: string } }) => (
          <DefaultLayout>
            <EventsListing initialLocation={decodeURIComponent(params.city)} />
          </DefaultLayout>
        )
      } />
      <Route path="/event/category/:category" component={
        ({ params }: { params: { category: string } }) => (
          <DefaultLayout>
            <EventsListing initialCategory={decodeURIComponent(params.category)} />
          </DefaultLayout>
        )
      } /> 
      <Route path="/search" component={
        () => (
          <DefaultLayout>
            <ProductsListing />
          </DefaultLayout>
        )
      } />
      <Route path="/event-search" component={
        () => (
          <DefaultLayout>
            <EventsListing />
          </DefaultLayout>
        )
      } />
      <ProtectedRoute
        path="/admin/featured-products"
        component={() => (
          <AdminLayout>
            <FeaturedProductManager />
          </AdminLayout>
        )}
        roles={["admin"]}
      />
      <ProtectedRoute
        path="/admin/applications"
        component={() => (
          <AdminLayout>
            <AdminApplications />
          </AdminLayout>
        )}
        roles={["admin"]}
      />
      <ProtectedRoute
        path="/admin/archives"
        component={() => (
          <AdminLayout>
            <AdminArchives />
          </AdminLayout>
        )}
        roles={["admin"]}
      />
      <ProtectedRoute
        path="/profile"
        component={
          () => (
            <DefaultLayout newsletter={false}>
              <AccountPage />
            </DefaultLayout>
          )
        }
        roles={["admin", "vendor", "customer", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor"
        component={() => (
          <VendorLayout>
            <VendorDashboard />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/events/new"
        component={() => (
          <VendorLayout>
            <VendorEventNew />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/events/:id/edit"
        component={() => (
          <VendorLayout>
            <VendorEventEdit />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/stalls/new/:eventId"
        component={() => (
          <VendorLayout>
            <VendorStallNew />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/stalls/:id/edit"
        component={() => (
          <VendorLayout>
            <VendorStallEdit />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/products/new/:stallId"
        component={() => (
          <VendorLayout>
            <VendorProductNew />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/products/:id/edit"
        component={() => (
          <VendorLayout>
            <VendorProductEdit />
          </VendorLayout>
        )}
        roles={["vendor", "organizer"]}
      />
      <ProtectedRoute
        path="/vendor/events/new"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/events/new").default; return <Page/>; })()} */}
            <VendorEventNew />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/events/:id/edit"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/events/[id]/edit").default; return <Page/>; })()} */}
            <VendorEventEdit />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/stalls/new/:eventId"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/stalls/new/[eventId]").default; return <Page/>; })()} */}
            <VendorStallNew />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/stalls/:id/edit"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/stalls/[id]/edit").default; return <Page/>; })()} */}
            <VendorStallEdit />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/products/new/:stallId"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/products/new/[stallId]").default; return <Page/>; })()} */}
            <VendorProductNew />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/vendor/products/:id/edit"
        component={() => (
          <VendorLayout>
            {/* {(() => { const Page = require("./pages/vendor/products/[id]/edit").default; return <Page/>; })()} */}
            <VendorProductEdit />
          </VendorLayout>
        )}
        roles={["vendor"]}
      />
      <ProtectedRoute
        path="/admin"
        component={() => (
          <AdminLayout>
            <AdminDashboard />
          </AdminLayout>
        )}
        roles={["admin"]}
      />
      <ProtectedRoute
        path="/users"
        component={() => (
          <AdminLayout>
            <AdminUsersDashboard/>
          </AdminLayout>
        )}
        roles={["admin"]}
      />
      <ProtectedRoute
        path="/organizer"
        component={() => (
          <OrganizerLayout>
            <OrganizerDashboard />
          </OrganizerLayout>
        )}
        roles={["organizer"]}
      />
      <ProtectedRoute
        path="/payment/thank-you/:id"
        component={() => (
          <DefaultLayout newsletter={false}>
            <ThankYouPage />
          </DefaultLayout>
        )}
        roles={["admin", "vendor", "customer", "organizer"]}
      />
      <ProtectedRoute
        path="/payment/cancel/:id"
        component={() => (
          <DefaultLayout newsletter={false}>
            <PaymentCancelPage />
          </DefaultLayout>
        )}
        roles={["admin", "vendor", "customer", "organizer"]}
      />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router />
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
