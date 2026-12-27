import type { Express, Request } from "express";
import { createServer, type Server } from "http";
import { setupAuth, requireAuth } from "./auth";
import { storage, OrderValidationError } from "./storage";
import { insertEventSchema } from "@shared/schema";
import { insertProductFeedbackSchema } from "@shared/schema";
import { insertCouponSchema } from "@shared/schema";
import { insertContactMessageSchema, insertVendorApplicationSchema } from "@shared/schema";
import crypto from "crypto";
import { config } from "./config";
import { exit } from "process";
import fs from "fs";
import path from "path";
import { sendDispatchEmail } from "./dispatch-email";
import { hourlyLimit } from "./rate-limit";
import { registerAccountRoutes } from "./account-routes";
import { createAccountToken, latestInvites } from "./account-tokens";
import {
  appUrl,
  sendApplicationApprovedEmail,
  sendApplicationReceivedEmail,
  sendInviteEmail,
  trySend,
} from "./account-emails";

export async function registerRoutes(app: Express): Promise<Server> {

  setupAuth(app);
  registerAccountRoutes(app);

  // Customers who leave PayHere without paying or cancelling would otherwise hold stock forever.
  const releaseAbandonedPayments = async () => {
    try {
      const expired = await storage.expireStalePayhereOrders(config.payhere.pendingOrderTtlMinutes);
      if (expired > 0) console.log(`Released ${expired} unpaid PayHere order(s)`);
    } catch (error) {
      console.error("Failed to release unpaid PayHere orders:", error);
    }
  };
  setInterval(releaseAbandonedPayments, 5 * 60 * 1000).unref();

  // Events
  app.get("/api/events", async (_req, res) => {
    const events = await storage.getEvents();
    res.json(events);
  });

  app.get("/api/events/paginate", async (req, res) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const pageSize = parseInt(req.query.pageSize as string) || 12;
      const searchTerm = req.query.searchTerm as string;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const sortBy = req.query.sortBy as string;

      const result = await storage.getPaginatedEvents(
        page,
        pageSize,
        searchTerm,
        startDate,
        endDate,
        sortBy
      );
      res.json(result);
    } catch (error) {
      console.error("Error fetching paginated events:", error);
      res.status(500).json({ message: "Failed to fetch events" });
    }
  });

  app.post("/api/events", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "vendor", "organizer"].includes(req.user.role)) {
      return res.status(403).json({ message: "Unauthorized - Vendor/Organizer access required" });
    }
    try {
      const parsedEvent = insertEventSchema.parse({
        ...req.body,
        vendorId: req.user.id,
        approved: false
      });
      const event = await storage.createEvent(parsedEvent);
      res.status(201).json(event);
    } catch (error) {
      res.status(400).json({ message: error instanceof Error ? error.message : "Invalid event data" });
    }
  });

  app.get("/api/events/category/:category", async (req, res) => {
    const event = await storage.getCategoryEvent(req.params.category);
    if (!event) return res.sendStatus(404);
    res.json(event);
  })

  app.get("/api/events/city/:city", async (req, res) => {
    const event = await storage.getCityEvent(req.params.city);
    if (!event) return res.sendStatus(404);
    res.json(event);
  })
  // Get archived events
  app.get("/api/events/archived", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const archivedEvents = await storage.getArchivedEvents();
    res.json(archivedEvents);
  });

  app.patch("/api/events/:id/approve", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "organizer"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid event ID" });
    }
    const event = await storage.updateEvent(id, {
      approved: true,
    });
    if (!event) return res.sendStatus(404);
    res.json(event);
  });

  app.get("/api/events/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    const event = await storage.getEvent(id);
    if (!event) return res.sendStatus(404);
    res.json(event);
  })

  app.get("/api/events/active/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid event ID" });
    }
    let event;
    if (!req.isAuthenticated() || !["admin", "organizer", "vendor"].includes(req.user.role)) {
      event = await storage.getActiveEvent(id);
    }else{
      event = await storage.getEvent(id);
    }
    if (!event) return res.sendStatus(404);
    res.json(event);
  })

  // Edit Event
  app.put("/api/events/:id", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "organizer", "vendor"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    try {
      // const event = await storage.updateEvent(parseInt(req.params.id), {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid event ID" });
      }
      const existing = await storage.getEvent(id);
      if (!existing) return res.sendStatus(404);
      const isOwner = existing.vendorId === req.user.id;
      const isAdmin = req.user.role === "admin";
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ message: "Forbidden" });
      }
      const parsedEvent = insertEventSchema.parse({
        ...req.body,
      });
      const event = await storage.updateEvent(id, parsedEvent);
      res.status(201).json(event);
    } catch (error) {
      res.status(400).json({ message: error instanceof Error ? error.message : "Invalid event data" });
    }
  });

  // Stalls
  app.get("/api/stalls", async (_req, res) => {
    const stalls = await storage.getStalls();
    res.json(stalls);
  });

  // Get archived stalls
  app.get("/api/stalls/archived", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const archivedStalls = await storage.getArchivedStalls();
    res.json(archivedStalls);
  });

  app.get("/api/events/:eventId/stalls", async (req, res) => {
    const stalls = await storage.getStallsByEvent(parseInt(req.params.eventId));
    res.json(stalls);
  });

  app.post("/api/stalls", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "vendor") {
      return res.sendStatus(403);
    }
    const stall = await storage.createStall({
      ...req.body,
      vendorId: req.user.id,
    });
    res.status(201).json(stall);
  });

  app.patch("/api/stalls/:id/approve", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid stall ID" });
    }
    const stall = await storage.updateStall(id, {
      approved: true,
    });
    if (!stall) return res.sendStatus(404);
    res.json(stall);
  });

  app.get("/api/stalls/:id", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "vendor", "organizer"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid stall ID" });
    }
    const stalls = await storage.getStall(id);
    res.json(stalls);
  });

  // Edit Stall
  app.put("/api/stalls/:id", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "vendor", "organizer"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid stall ID" });
    }
    const existing = await storage.getStall(id);
    if (!existing) return res.sendStatus(404);
    const isOwner = existing.vendorId === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const stall = await storage.updateStall(id, req.body);
    if (!stall) return res.sendStatus(404);
    res.json(stall);
  });

  // Products
  app.get("/api/products", async (_req, res) => {
    const products = await storage.getProducts();
    res.json(products);
  });

  app.get("/api/products/all", async (_req, res) => {
    const products = await storage.getProductsAll();
    res.json(products);
  });

  app.get("/api/products/feature", async (_req, res) => {
    const products = await storage.getProductsFeatured();
    res.json(products);
  });

  app.get("/api/products/paginate", async (req, res) => {
    const page = parseInt(req.query.page as string) || 1;
    const pageSize = parseInt(req.query.pageSize as string) || 10;
    const searchTerm = req.query.searchTerm as string;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const category = req.query.category as string;
    const minPrice = req.query.minPrice ? parseFloat(req.query.minPrice as string) : undefined;
    const maxPrice = req.query.maxPrice ? parseFloat(req.query.maxPrice as string) : undefined;
    const sortBy = req.query.sortBy as string;
    const sortOrder = req.query.sortOrder as string;

    const products = await storage.getPaginatedProducts(
      page,
      pageSize,
      searchTerm,
      startDate,
      endDate,
      category,
      minPrice,
      maxPrice,
      sortBy,
      sortOrder
    );
    res.json(products);
  });

  // Get archived products
  app.get("/api/products/archived", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const archivedProducts = await storage.getArchivedProducts();
    res.json(archivedProducts);
  });

  app.get("/api/stalls/:stallId/products", async (req, res) => {
    const products = await storage.getProductsByStall(parseInt(req.params.stallId));
    res.json(products);
  });

  app.post("/api/products", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "vendor") {
      return res.sendStatus(403);
    }
    const targetStall = await storage.getStall(req.body.stallId);
    if (!targetStall || (req.user.role !== "admin" && targetStall.vendorId !== req.user.id)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const product = await storage.createProduct({
      ...req.body,
      // availableStock: req.body.stock,
    });
    res.status(201).json(product);
  });

  app.patch("/api/products/:id/approve", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "organizer"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid product ID" });
    }
    const product = await storage.updateProduct(id, {
      approved: true,
    });
    if (!product) return res.sendStatus(404);
    res.json(product);
  });

  app.get("/api/products/:id", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "vendor", "organizer"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }
    const product = await storage.getProduct(id);
    if (!product) return res.sendStatus(404);
    // Unapproved products are visible only to their own vendor, admins and organizers.
    if (!product.approved && req.user.role === "vendor") {
      const stall = await storage.getStall(product.stallId);
      if (stall?.vendorId !== req.user.id) return res.sendStatus(404);
    }
    res.json(product);
  });

  app.get("/api/product/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid product ID" });
    }
    const product = await storage.getProductDetails(id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
  });

  app.get("/api/product/:id/relative", async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid product ID" });
    }
    const product = await storage.getProductsByRelative(id);
    if (!product) return res.status(404).json({ error: "Products not found" });
    res.json(product);
  });

  // Product featured management
  app.get("/api/products/feature/manager", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const products = await storage.getProductsForFeaturedManager();
    // const products = await storage.getProducts();
    console.log(products);
    res.json(products);
  });

  app.post("/api/products/feature/manager", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    try {
      const { productIds } = req.body;
      await storage.updateFeaturedProducts(productIds, true);
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating featured products:", error);
      res.status(500).json({ error: "Failed to update featured products" });
    }
  });

  // Edit Product
  app.put("/api/products/:id", async (req, res) => {
    if (!req.isAuthenticated() || !["admin", "vendor"].includes(req.user.role)) {
      return res.sendStatus(403);
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid product ID" });
    }
    const updatedBody = {
      ...req.body,
      // availableStock: req.body.stock !== undefined ? req.body.stock : req.body.availableStock
    };
    const current = await storage.getProduct(id);
    if (!current) return res.sendStatus(404);
    const stall = await storage.getStall(current.stallId);
    const isOwner = stall?.vendorId === req.user.id;
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Forbidden" });
    }
    const product = await storage.updateProduct(id, updatedBody);
    if (!product) return res.sendStatus(404);
    res.json(product);
  });

  app.get("/api/cart", async (req, res) => {
    const cartToken = req.headers["x-cart-token"];
    const userId = req.user?.id;
    // if (!req.isAuthenticated() && !cartToken) {
    if (!userId && !cartToken) {
      return res.status(401).json({ message: "Missing user ID or cart token" });
    }
    const items = await storage.getCartItems(
      req.isAuthenticated() ? req.user.id : undefined,
      cartToken?.toString() || null
    );
    res.json(items);
  });

  app.post("/api/cart", async (req, res) => {
    const cartToken = req.headers["x-cart-token"];
    const userId = req.user?.id;

    if (!userId && !cartToken) {
      return res.status(401).json({ message: "Missing user ID or cart token" });
    }

    try {
      const cartItem = await storage.addToCart({
        ...req.body,
        userId: userId || null,
        cartToken: cartToken || null
      });
      res.json(cartItem);
    } catch (error) {
      if (error instanceof Error) {
        res.status(400).json({ message: error.message });
      } else {
        res.status(500).json({ message: 'Failed to add item to cart' });
      }
    }
  });

  app.patch("/api/cart/:id", async (req, res) => {
    const cartToken = req.headers["x-cart-token"];
    const userId = req.user?.id;

    if (!userId && !cartToken) {
      return res.status(401).json({ message: "Missing user ID or cart token" });
    }
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid cart item ID" });
    }
    const cartItem = await storage.updateCartItem(
      id,
      req.body.quantity,
      userId,
      cartToken as string
    );
    if (!cartItem) return res.sendStatus(404);
    res.json(cartItem);
  });

  app.delete("/api/cart/:id", async (req, res) => {
    const cartToken = req.headers["x-cart-token"];
    const userId = req.user?.id;

    if (!userId && !cartToken) {
      return res.status(400).json({ message: "Missing user ID or cart token" });
    }

    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid cart item ID" });
    }

    const success = await storage.removeFromCart(
      id,
      userId,
      cartToken as string
    );
    if (!success) return res.sendStatus(404);
    res.sendStatus(204);
  });

  // Orders endpoints
  app.post("/api/orders", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    try {
      const { fullName, phone, items, couponCode } = req.body;
      const order = await storage.createOrder({
        fullName,
        phone,
        items,
        couponCode,
        user_id: req.user.id,
        paymentMethod: "cod",
      });
      res.status(201).json(order);
    } catch (error) {
      if (error instanceof OrderValidationError) {
        return res.status(400).json({ message: error.message });
      }
      console.error("COD order creation error:", error);
      res.status(500).json({ message: "Failed to create order" });
    }
  });

  // PayHere checkout
  app.post("/api/orders/payhere", async (req, res) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: "User not authenticated" });
      }

      const { fullName, email, phone, items, couponCode } = req.body;

      // Create order in your database first. The total comes from the database, not the request.
      const order = await storage.createOrder({
        fullName,
        phone,
        items,
        couponCode,
        user_id: req.user.id,
        paymentMethod: "payhere"
      });

      const merchantId = config.payhere.merchantId;
      const merchantSecret = config.payhere.merchantSecret;
      const currency = "LKR";
      const orderId = order.id.toString();
      const amountFormatted = (order.total / 100).toFixed(2);
      const orderLines = await storage.getOrder(order.id);
      const itemNames = (orderLines[0] as any)?.items
        ?.map((item: any) => item.product?.name)
        .filter(Boolean)
        .join(", ");

      const hash = crypto
        .createHash("md5")
        .update(
          `${merchantId}${orderId}${amountFormatted}${currency}${crypto
            .createHash("md5")
            .update(merchantSecret)
            .digest("hex")
            .toUpperCase()}`
        )
        .digest("hex")
        .toUpperCase();

      const payhereData = {
        merchant_id: merchantId,
        // return_url: `https://${req.get("host")}/payment/thank-you/${orderId}`,
        // cancel_url: `https://${req.get("host")}/payment/cancel/${orderId}`,
        // notify_url: `https://${req.get("host")}/api/payhere/notify`,
        return_url: `https://tapgrabnow.com/payment/thank-you/${orderId}`,
        cancel_url: `https://tapgrabnow.com/payment/cancel/${orderId}`,
        notify_url: `https://tapgrabnow.com/api/payhere/notify`,
        order_id: orderId,
        items: itemNames || "Events",
        amount: amountFormatted,
        currency: currency,
        first_name: fullName.split(" ")[0],
        last_name: fullName.split(" ").slice(1).join(" ") || "Customer",
        email: email,
        phone: phone,
        address: "Colombo",
        city: "Colombo",
        country: "Sri Lanka",
        hash: hash,
      };

      res.json({ checkoutUrl: config.payhere.checkoutUrl, fields: payhereData });
    } catch (error) {
      if (error instanceof OrderValidationError) {
        return res.status(400).json({ message: error.message });
      }
      console.error("PayHere checkout error:", error);
      res.status(500).json({ message: "Failed to initiate PayHere payment" });
    }
  });

  // PayHere sends the customer here when they cancel. Only the order's owner (or an admin) can
  // cancel it, only an unpaid PayHere order changes, and the page always gets the current order back.
  app.post("/payment/cancel/:order_id", requireAuth, async (req, res) => {
    try {
      const orderId = parseInt(req.params.order_id);
      if (isNaN(orderId)) {
        return res.status(400).json({ error: "Invalid order ID" });
      }

      const order = await storage.getOrder(orderId);
      if (!order || order.length === 0) {
        return res.status(404).json({ error: "Order not found" });
      }
      if (order[0].user_id !== req.user!.id && req.user!.role !== "admin") {
        return res.status(403).json({ error: "Forbidden" });
      }

      if (order[0].paymentMethod === "payhere") {
        // Restores stock and the cart; does nothing if the order is already paid or released.
        await storage.releasePendingOrder(orderId, "cancelled");
      }

      res.json(await storage.getOrder(orderId));
    } catch (error) {
      console.error("Payment cancel error:", error);
      res.status(500).json({ error: "Failed to process payment cancellation" });
    }
  });

  // PayHere notification handler
  app.post("/api/payhere/notify", async (req, res) => {
    try {
      const { merchant_id, order_id, payment_id, payhere_amount, payhere_currency, 
              status_code, md5sig, status_message } = req.body;

      // Log the notification
      const logDir = path.join(process.cwd(), "logs");
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir);
      }
      const logFile = path.join(logDir, "payhere.log");
      const logEntry = `${new Date().toISOString()} - Order: ${order_id}, Status: ${status_code}, Message: ${status_message}, Body: ${JSON.stringify(req.body)}\n`;
      fs.appendFileSync(logFile, logEntry);

      // Verify the PayHere signature
      const merchantSecret = config.payhere.merchantSecret;
      const hash = crypto
        .createHash("md5")
        .update(
          `${merchant_id}${order_id}${payhere_amount}${payhere_currency}${status_code}${crypto
            .createHash("md5")
            .update(merchantSecret)
            .digest("hex")
            .toUpperCase()}`
        )
        .digest("hex")
        .toUpperCase();

      if (hash !== md5sig || merchant_id !== config.payhere.merchantId) {
        return res.status(400).json({ error: "Invalid signature" });
      }

      const orderId = parseInt(order_id);
      const [order] = await storage.getOrder(orderId);
      if (!order) {
        return res.status(404).json({ error: "Order not found" });
      }

      // The paid amount must match what this order costs.
      const expectedAmount = (order.total / 100).toFixed(2);
      if (Number(payhere_amount).toFixed(2) !== expectedAmount || payhere_currency !== "LKR") {
        console.error(`PayHere amount mismatch for order ${orderId}: got ${payhere_amount} ${payhere_currency}, expected ${expectedAmount} LKR`);
        return res.status(400).json({ error: "Amount mismatch" });
      }

      // Status codes: 2 success, 0 pending, -1 cancelled, -2 failed, -3 chargedback
      const statusCode = Number(status_code);
      if (statusCode === 2) {
        await storage.markOrderPaid(orderId, payment_id);
      } else if (statusCode === -1 || statusCode === -2) {
        // Gives the stock and the cart back; does nothing if the order is no longer pending.
        await storage.releasePendingOrder(orderId, "failed");
        await storage.updateOrder(orderId, { paymentId: payment_id });
      } else if (statusCode === -3) {
        console.warn(`PayHere chargeback for order ${orderId} (payment ${payment_id})`);
        await storage.updateOrder(orderId, { status: "chargedback", paymentId: payment_id });
      }

      res.json({ status: "success" });
    } catch (error) {
      console.error("PayHere notification error:", error);
      res.status(500).json({ error: "Failed to process PayHere notification" });
    }
  });

  app.get("/api/orders/:id", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);

    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid order ID" });
      }
      const order = await storage.getOrder(id);
      if (!order) return res.sendStatus(404);

      // Check if the user owns this order or is an admin
      if (order[0].user_id !== req.user.id && req.user.role !== "admin") {
        return res.sendStatus(403);
      }

      res.json(order);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch order details" });
    }
  });

  // Orders split by stall, with items and pickup status (account page)
  app.get("/api/user/orders/details", requireAuth, async (req, res) => {
    try {
      res.json(await storage.getUserOrderDetails(req.user!.id));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  app.get("/api/user/orders", requireAuth,  async (req, res) => {
    // if (!req.isAuthenticated()) return res.sendStatus(401);
    try {
      const orders = await storage.getUserOrders(req.user?.id);
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch orders" });
    }
  });

  // Get stall-specific order details (requires auth)
  app.get("/api/stall-orders/:orderId/:stallId", requireAuth, async (req, res) => {
    try {
      const orderId = parseInt(req.params.orderId);
      const stallId = parseInt(req.params.stallId);

      // Access control: admin can access; vendor can access only if owns the stall; customer can access only if owns the order
      const stall = await storage.getStall(stallId);
      const order = await storage.getOrder(orderId);
      const isAdmin = req.user?.role === "admin";
      const isVendorOwner = stall?.vendorId === req.user?.id;
      const isOrderOwner = Array.isArray(order) && order[0]?.user_id === req.user?.id;
      if (!isAdmin && !isVendorOwner && !isOrderOwner) {
        return res.status(403).json({ message: "Forbidden" });
      }

      const orderDetails = await storage.getStallOrder(orderId, stallId);
      res.json(orderDetails);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch stall order details" });
    }
  });

  // Update delivery status (requires auth)
  app.put("/api/stall-orders/:orderId/:stallId/delivery", requireAuth, async (req, res) => {
    const orderId = parseInt(req.params.orderId);
    const stallId = parseInt(req.params.stallId);
    const { status, notes } = req.body;

    if (!['pending', 'ready', 'delivered'].includes(status)) return res.status(400).json({ error: "Status should be either 'pending' | 'ready' | 'delivered'" });
    try {
      // Only admin or the stall's vendor can update delivery status
      const stall = await storage.getStall(stallId);
      const isAdmin = req.user?.role === "admin";
      const isVendorOwner = stall?.vendorId === req.user?.id;
      // return res.json({ stallVendorId: stall?.vendorId, userId: req.user?.id });
      if (!isAdmin && !isVendorOwner) {
        return res.status(403).json({ message: "Forbidden" });
      }
      // Get existing delivery status before update to prevent re-sending emails
      // const stallOrders = await storage.getStallOrder(orderId, stallId);
      // const previousStatus = stallOrders?.[0]?.items?.deliveryStatus?.status;
      const updated = await storage.updateDeliveryStatus(orderId, stallId, status, notes);

      // A repeated "delivered" update must not send the customer another email.
      // if (status === 'delivered' && previousStatus !== 'delivered') {
      //   const dispatchEmail = await storage.getDispatchEmail(orderId, stallId);
      //   if (dispatchEmail) {
      //     try {
      //       await sendDispatchEmail(dispatchEmail);
      //     } catch (emailError) {
      //       // The delivery-status update has already succeeded, so do not report it as failed.
      //       console.error(`Failed to send dispatch email for order ${orderId}:`, emailError);
      //     }
      //   }
      // }
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: "Failed to update delivery status" });
    }
  });

  // "Apply for a stall" from the Sell with us page. Public, so it has a hidden honeypot
  // field and a small per-address limit to keep bots out.
  const applicationLimit = hourlyLimit(5);
  app.post("/api/vendor-applications", async (req, res) => {
    if (req.body?.website) return res.status(201).json({ ok: true }); // honeypot: pretend it worked
    const ip = req.ip ?? "unknown";
    if (!applicationLimit.allowed(ip)) {
      return res.status(429).json({ message: "Too many applications from this connection. Please try again later." });
    }
    const parsed = insertVendorApplicationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Please check the form." });
    }
    try {
      // Already selling or organising with us? Point them to their dashboard instead.
      const SELLER_ROLES = ["vendor", "organizer", "admin"];
      if (req.user && SELLER_ROLES.includes(req.user.role)) {
        return res.status(409).json({
          message: "Your account already has dashboard access. Add a stall from your dashboard instead.",
        });
      }
      const existing = await storage.findUserByEmailInsensitive(parsed.data.email);
      if (existing && SELLER_ROLES.includes(existing.role)) {
        return res.status(409).json({
          message: "This email already belongs to a vendor or organiser account. Log in to your dashboard instead.",
        });
      }
      const open = await storage.findOpenVendorApplication(parsed.data.email);
      if (open) {
        const sent = open.createdAt
          ? ` on ${open.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
          : "";
        return res.status(409).json({
          message: `We already have your application${sent}. We’ll be in touch soon.`,
        });
      }

      const application = await storage.createVendorApplication({ ...parsed.data, userId: req.user?.id ?? null });
      applicationLimit.record(ip);
      // Don't hold up the response for the email; a failure is only logged.
      void trySend("application received", () =>
        sendApplicationReceivedEmail({ to: application.email, name: application.name, businessName: application.businessName }),
      );
      res.status(201).json({ id: application.id });
    } catch (error) {
      console.error("Failed to save vendor application", error);
      res.status(500).json({ message: "We couldn’t send your application. Please try again." });
    }
  });

  // Contact page messages; same protection as applications.
  const contactLimit = hourlyLimit(5);
  app.post("/api/contact-messages", async (req, res) => {
    if (req.body?.website) return res.status(201).json({ ok: true }); // honeypot
    const ip = req.ip ?? "unknown";
    if (!contactLimit.allowed(ip)) {
      return res.status(429).json({ message: "Too many messages from this connection. Please try again later." });
    }
    const parsed = insertContactMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Please check the form." });
    }
    try {
      const message = await storage.createContactMessage({ ...parsed.data, userId: req.user?.id ?? null });
      contactLimit.record(ip);
      res.status(201).json({ id: message.id });
    } catch (error) {
      console.error("Failed to save contact message", error);
      res.status(500).json({ message: "We couldn’t send your message. Please try again." });
    }
  });

  app.get("/api/contact-messages", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(403);
    res.json(await storage.getContactMessages());
  });

  app.get("/api/vendor-applications", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(403);
    const applications = await storage.getVendorApplicationsForAdmin();
    const invites = await latestInvites(applications.map((a) => a.id));
    res.json(applications.map((a) => ({ ...a, invite: invites.get(a.id) ?? null })));
  });

  // Admin: mark an application contacted, declined or back to new. Approving happens by
  // granting access below, so the account and the application always agree.
  app.patch("/api/vendor-applications/:id/status", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(403);
    const id = Number(req.params.id);
    const status = req.body?.status;
    if (!Number.isInteger(id) || !["new", "contacted", "declined"].includes(status)) {
      return res.status(400).json({ message: "Invalid application or status." });
    }
    const updated = await storage.updateVendorApplication(id, { status });
    if (!updated) return res.status(404).json({ message: "Application not found." });
    res.json(updated);
  });

  // Admin: give the applicant's account vendor or organiser access and approve the application.
  app.post("/api/vendor-applications/:id/grant", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(403);
    const id = Number(req.params.id);
    const role = req.body?.role;
    if (!Number.isInteger(id) || !["vendor", "organizer"].includes(role)) {
      return res.status(400).json({ message: "Choose vendor or organiser access." });
    }
    try {
      const application = await storage.getVendorApplication(id);
      if (!application) return res.status(404).json({ message: "Application not found." });

      const account = await storage.findApplicantAccount(application);
      if (!account) {
        // No account yet: approve and email a link to set one up with this role.
        const updated = await storage.updateVendorApplication(id, { status: "approved" });
        const emailSent = await sendApplicationInvite(req, application, role);
        return res.json({ application: updated, account: null, invited: true, emailSent });
      }
      if (account.role === "admin") {
        return res.status(409).json({ message: "That account is an admin; its role wasn’t changed." });
      }

      const user = account.role === role ? account : await storage.updateUseRole(account.id, role);
      if (!user) return res.status(404).json({ message: "Account not found." });
      const updated = await storage.updateVendorApplication(id, { status: "approved", userId: user.id });
      const emailSent = user.email
        ? await trySend("application approved", () =>
            sendApplicationApprovedEmail({
              to: user.email!,
              name: application.name,
              role,
              loginUrl: `${appUrl(req)}/login`,
            }),
          )
        : false;
      res.json({
        application: updated,
        account: { id: user.id, username: user.username, email: user.email, role: user.role, status: user.status },
        invited: false,
        emailSent,
      });
    } catch (error) {
      console.error("Failed to grant access", error);
      res.status(500).json({ message: "Couldn’t grant access. Please try again." });
    }
  });

  /** Emails a set-up link for an approved application; earlier links stop working. */
  async function sendApplicationInvite(
    req: Request,
    application: { id: number; email: string; name: string; businessName: string },
    role: "vendor" | "organizer",
  ) {
    const { token, expiresAt } = await createAccountToken({
      purpose: "invite",
      email: application.email,
      applicationId: application.id,
      role,
    });
    return trySend("invite", () =>
      sendInviteEmail({
        to: application.email,
        name: application.name,
        businessName: application.businessName,
        role,
        url: `${appUrl(req)}/set-up-account?token=${token}`,
        expiresAt,
      }),
    );
  }

  // Admin: send a fresh set-up link, e.g. when the first one expired.
  app.post("/api/vendor-applications/:id/resend-invite", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(403);
    const id = Number(req.params.id);
    const role = req.body?.role;
    if (!Number.isInteger(id) || !["vendor", "organizer"].includes(role)) {
      return res.status(400).json({ message: "Choose vendor or organiser access." });
    }
    try {
      const application = await storage.getVendorApplication(id);
      if (!application) return res.status(404).json({ message: "Application not found." });
      if (application.status !== "approved") {
        return res.status(409).json({ message: "Grant access first; invites are for approved applications." });
      }
      if (await storage.findApplicantAccount(application)) {
        return res.status(409).json({ message: "They already have an account, so no invite is needed." });
      }
      const emailSent = await sendApplicationInvite(req, application, role);
      if (!emailSent) return res.status(502).json({ message: "The invite email couldn’t be sent. Please try again." });
      res.json({ ok: true });
    } catch (error) {
      console.error("Failed to resend invite", error);
      res.status(500).json({ message: "Couldn’t send the invite. Please try again." });
    }
  });

  app.post("/api/subscribers", async (req, res) => {
    try {
      const subscriber = await storage.createSubscriber(req.body.email);
      return res.status(201).json(subscriber);
    } catch (error) {
      res.status(400).json({
        message: error instanceof Error ? error.message : "Failed to subscribe"
      });
    }
  });


  // Cron job endpoint to archive expired events
  app.post("/api/cron/archive-expired-events", async (req, res) => {
    try {
      // Optional: Add some basic security with a secret key
      const { secret } = req.body;
      if (secret !== process.env.CRON_SECRET) {
        return res.status(401).json({ message: "Unauthorized: Invalid secret key" });
      }

      // Archive expired events
      const archivedCount = await storage.archiveExpiredEvents();

      return res.status(200).json({
        success: true,
        message: `Successfully archived ${archivedCount} expired events and their associated stalls and products.`,
        archivedCount
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Failed to archive expired events",
        error: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  // Coupon endpoints
  // Get all coupons for an event
  app.get("/api/events/:id/coupons", async (req, res) => {
    try {
      const eventId = parseInt(req.params.id);
      if (isNaN(eventId)) {
        return res.status(400).json({ error: "Invalid event ID" });
      }
      const coupons = await storage.getCoupons(eventId);
      
      // Get excluded stalls for each coupon
      const couponsWithExcludedStalls = await Promise.all(
        coupons.map(async (coupon) => {
          const excludedStallIds = await storage.getExcludedStalls(coupon.id);
          return {
            ...coupon,
            excludedStalls: excludedStallIds.map(stallId => ({ stallId }))
          };
        })
      );
      
      res.json(couponsWithExcludedStalls);
    } catch (error) {
      console.error("Error fetching coupons:", error);
      res.status(500).json({ error: "Failed to fetch coupons" });
    }
  });

  // Create a new coupon
  app.post("/api/events/:id/coupons", async (req, res) => {
    if (!req.isAuthenticated() || !['admin', 'organizer'].includes(req.user.role)) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    try {
      const eventId = parseInt(req.params.id);
      
      const couponData = insertCouponSchema.parse({
        ...req.body,
        eventId,
        createdBy: req.user.id
      });
      
      const excludedStallIds = req.body.excludedStallIds || [];
      delete couponData.excludedStallIds;
      
      const coupon = await storage.createCoupon(couponData);
      
      // Add excluded stalls
      for (const stallId of excludedStallIds) {
        await storage.addExcludedStall(coupon.id, stallId);
      }
      
      // Get the complete coupon with excluded stalls
      const excludedStalls = await storage.getExcludedStalls(coupon.id);
      
      res.status(201).json({
        ...coupon,
        excludedStalls: excludedStalls.map(stallId => ({ stallId }))
      });
    } catch (error) {
      console.error("Error creating coupon:", error);
      res.status(400).json({ error: error instanceof Error ? error.message : "Failed to create coupon" });
    }
  });

  // Update a coupon
  app.put("/api/coupons/:id", async (req, res) => {
    if (!req.isAuthenticated() || !['admin', 'organizer'].includes(req.user.role)) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    try {
      const couponId = parseInt(req.params.id);
      if (isNaN(couponId)) {
        return res.status(400).json({ error: "Invalid coupon ID" });
      }
      
      const couponData = { ...req.body };
      const excludedStallIds = req.body.excludedStallIds || [];
      delete couponData.excludedStallIds;
      
      // Update coupon
      const updatedCoupon = await storage.updateCoupon(couponId, couponData);
      
      if (!updatedCoupon) {
        return res.status(404).json({ error: "Coupon not found" });
      }
      
      // Get current excluded stalls
      const currentExcludedStalls = await storage.getExcludedStalls(couponId);
      
      // Remove stalls that are no longer excluded
      for (const stallId of currentExcludedStalls) {
        if (!excludedStallIds.includes(stallId)) {
          await storage.removeExcludedStall(couponId, stallId);
        }
      }
      
      // Add newly excluded stalls
      for (const stallId of excludedStallIds) {
        if (!currentExcludedStalls.includes(stallId)) {
          await storage.addExcludedStall(couponId, stallId);
        }
      }
      
      // Get updated excluded stalls
      const updatedExcludedStalls = await storage.getExcludedStalls(couponId);
      
      res.json({
        ...updatedCoupon,
        excludedStalls: updatedExcludedStalls.map(stallId => ({ stallId }))
      });
    } catch (error) {
      console.error("Error updating coupon:", error);
      res.status(400).json({ error: error instanceof Error ? error.message : "Failed to update coupon" });
    }
  });

  // Delete a coupon
  app.delete("/api/coupons/:id", async (req, res) => {
    if (!req.isAuthenticated() || !['admin', 'organizer'].includes(req.user.role)) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    try {
      const couponId = parseInt(req.params.id);
      if (isNaN(couponId)) {
        return res.status(400).json({ error: "Invalid coupon ID" });
      }
      
      await storage.deleteCoupon(couponId);
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting coupon:", error);
      res.status(500).json({ error: "Failed to delete coupon" });
    }
  });

  // Validate a coupon code
  app.post("/api/validate-coupon", async (req, res) => {
    try {
      const {code, productIds} = req.body;

      if (!code) {
        return res.status(400).json({ error: "Coupon code is required" });
      }
      
      // Use the improved validateCoupon method
      const validationResult = await storage.validateCoupon(code, productIds);
      
      // Return the validation result
      res.json(validationResult);
    } catch (error) {
      console.error("Error validating coupon:", error);
      res.status(500).json({ error: "Failed to validate coupon" });
    }
  });


   // System Settings Routes
  app.get("/api/settings/feedback", async (req, res) => {
    const feedbackEnabled = await storage.getSystemSetting("feedback_enabled");
    res.json({ enabled: feedbackEnabled === "true" });
  });

  app.patch("/api/settings/feedback", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const { enabled } = req.body;
    await storage.setSystemSetting(
      "feedback_enabled",
      enabled ? "true" : "false",
      "Controls whether product feedback feature is enabled"
    );
    res.json({ success: true });
  });

  // Product Feedback Routes
  app.post("/api/product/:productId/feedback", async (req, res) => {

    if (!req.isAuthenticated()) {
      return res.sendStatus(403);
    }
    const productId = parseInt(req.params.productId);
    const userId = req.user!.id;

    try {
      const canProvideFeedback = await storage.canUserProvideFeedback(userId, productId);
      if (!canProvideFeedback) {
        return res.status(403).json({
          error: "You are not eligible to provide feedback for this product"
        });
      }

      const feedbackData = insertProductFeedbackSchema.parse({
        ...req.body,
        productId,
        userId,
      });

      const feedback = await storage.createProductFeedback(feedbackData);
      res.json(feedback);
    } catch (error) {
      if (error instanceof Error) {
        res.status(400).json(error.message);
      } else {
        res.status(500).json({ error: "Failed to create feedback" });
      }
    }
  });

  app.get("/api/products/:productId/feedback", async (req, res) => {
    try {
      const productId = parseInt(req.params.productId);
      if (isNaN(productId)) {
        return res.status(400).json({ error: "Invalid product ID" });
      }
      const feedback = await storage.getProductFeedback(productId);
      res.json(feedback);
    } catch (error) {
      console.error("Error fetching product feedback:", error);
      res.status(500).json({ error: "Failed to fetch product feedback" });
    }
  });

  app.put("/api/feedback/:feedbackId/status", async (req, res) => {
    // Only admins moderate feedback (this used && and let any logged-in user through).
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(403);
    }
    const feedbackId = parseInt(req.params.feedbackId);
    if (isNaN(feedbackId)) {
      return res.status(400).json({ error: "Invalid feedback ID" });
    }
    const { status } = req.body;

    if (status !== "approved" && status !== "rejected") {
      return res.status(400).json({ error: "Invalid status" });
    }

    try {
      await storage.updateFeedbackStatus(feedbackId, status);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to update feedback status" });
    }
  });

  app.get("/api/products/:productId/user-feedback", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.sendStatus(403);
    }
    const productId = parseInt(req.params.productId);
    const userId = req.user!.id;

    const feedback = await storage.getUserProductFeedback(userId, productId);
    res.json(feedback);
  });

  app.get("/api/products/:productId/order", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.sendStatus(403);
    }

    const productId = parseInt(req.params.productId);
    const userId = req.user!.id;

    try {

      const orderResults = await storage.getUserExistingOrderForProduct(userId, productId);

      if (orderResults.length === 0) {
        return res.json({ orderId: null });
      }

      res.json({ orderId: orderResults[0].orderId });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch order information" });
    }
  });

  app.get("/api/products/:productId/can-feedback", async (req, res) => {
    if (!req.isAuthenticated()) {
      return res.sendStatus(403);
    }

    const productId = parseInt(req.params.productId);
    const userId = req.user!.id;

    const canProvideFeedback = await storage.canUserProvideFeedback(userId, productId);
    res.json({ canProvideFeedback });
  });

  // Vendor mobile API
  app.get("/api/vendor/events", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventsList = await storage.getVendorEvents(req.user.id);
      res.json(eventsList);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch vendor events" });
    }
  });

  app.get("/api/vendor/events/:eventId", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventId = parseInt(req.params.eventId);
      const event = await storage.getEvent(eventId);
      if (!event) return res.sendStatus(404);
      const stalls = await storage.getVendorEventStalls(req.user.id, eventId);
      res.json({ event, stalls });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch event" });
    }
  });

  app.get("/api/vendor/events/:eventId/stalls", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventId = parseInt(req.params.eventId);
      const stalls = await storage.getVendorEventStalls(req.user.id, eventId);
      res.json(stalls);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stalls" });
    }
  });

  app.get("/api/vendor/events/:eventId/stalls/:stallId/orders", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventId = parseInt(req.params.eventId);
      const stallId = parseInt(req.params.stallId);
      const stall = await storage.getStall(stallId);
      if (!stall || stall.vendorId !== req.user.id || stall.eventId !== eventId) {
        return res.status(403).json({ message: "Forbidden" });
      }
      const orders = await storage.getVendorStallOrders(stallId);
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stall orders" });
    }
  });

  app.get("/api/vendor/events/:eventId/orders", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventId = parseInt(req.params.eventId);
      const orders = await storage.getVendorEventOrders(req.user.id, eventId);
      res.json(orders);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch event orders" });
    }
  });

  app.get("/api/vendor/events/:eventId/sales", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventId = parseInt(req.params.eventId);
      const sales = await storage.getVendorEventSales(req.user.id, eventId);
      res.json(sales);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch sales" });
    }
  });
// To be deprecated as we already have "/api/vendor/orders/grouped" 
// Following function is access by mobile vendor app
  app.get("/api/vendor/orders", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const eventsList = await storage.getVendorEvents(req.user.id);
      const all: any[] = [];
      for (const ev of eventsList) {
        const orders = await storage.getVendorEventOrders(req.user.id, ev.id);
        all.push(...orders);
      }
      // De-duplicate by order id
      const map = new Map<number, any>();
      for (const o of all) { map.set(o.id, o); }
      res.json(Array.from(map.values()));
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch vendor orders" });
    }
  });

  // Vendor: all orders grouped hierarchically by Event -> Stall -> Order
  app.get("/api/vendor/orders/grouped", requireAuth, async (req, res) => {
    if (!req.user || !["vendor", "admin"].includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    try {
      const grouped = await storage.getVendorOrdersGrouped(req.user.id);
      res.json(grouped);
    } catch (error) {
      console.error("Failed to fetch grouped vendor orders:", error);
      res.status(500).json({ message: "Failed to fetch grouped vendor orders" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
