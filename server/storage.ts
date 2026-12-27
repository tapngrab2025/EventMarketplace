import { IStorage } from "./types";
import {
  User,
  Event,
  Stall,
  Product,
  CartItem,
  InsertUser,
  InsertEvent,
  InsertStall,
  InsertProduct,
  InsertCartItem,
  users,
  events,
  stalls,
  products,
  cartItems,
  Profile,
  profile,
  InsertOrder,
  Order,
  orders,
  orderItems,
  ProductWithDetails,
  orderDeliveryStatus,
  Subscriber,
  InsertSubscriber,
  subscribers,
  InsertProfile,
  system_settings,
  product_feedback,
  coupons,
  couponExcludedStalls,
  Coupon,
  InsertCoupon,
  OrderItem,
  UpdateOrder,
  vendorApplications,
  contactMessages,
  ContactMessage,
  InsertContactMessage,
  VendorApplication,
  InsertVendorApplication,
} from "@shared/schema";
import { db, pool } from "./db";
import { eq, ne, and, gte, lte, lt, sql, like, ilike, or, between, inArray, count, asc, desc } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { PgColumn } from "drizzle-orm/pg-core";
import fs from 'fs';
import path from 'path';

const PostgresSessionStore = connectPg(session);

/** An order the customer can fix (empty cart, out of stock, bad coupon); the message is safe to show. */
export class OrderValidationError extends Error {}

function lower(column: PgColumn<any, any, any>): any {
  return sql`LOWER(${column})`;
}

export class DatabaseStorage implements IStorage {
  sessionStore: session.Store;

  constructor() {
    this.sessionStore = new PostgresSessionStore({
      pool,
      createTableIfMissing: true,
      // tableName: 'sessions', // Explicitly set the table name!
    });
  }


  // User operations
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserProfile(userId: number): Promise<Profile[]> {
    return await db
      .select()
      .from(profile)
      .where(eq(profile.userId, userId));
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, username));
    return user;
  }

  async getUserByUserEmail(email: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUser(
    id: number,
    user: Partial<User>,
    userProfile: Partial<Profile>
  ): Promise<[User | undefined, Profile | undefined]> {
    // Update user data (skipped when nothing on the user row changes, which Drizzle rejects)
    const userChanges = Object.fromEntries(Object.entries(user).filter(([, v]) => v !== undefined));
    const [updated] = Object.keys(userChanges).length
      ? await db.update(users).set(userChanges).where(eq(users.id, id)).returning()
      : await db.select().from(users).where(eq(users.id, id));

    // Check if profile exists
    const [existingProfile] = await db.select()
      .from(profile)
      .where(eq(profile.userId, id));

    let updatedProfile;
    if (existingProfile) {
      // Update existing profile
      [updatedProfile] = await db.update(profile)
        .set(userProfile)
        .where(eq(profile.userId, id))
        .returning();
    } else {
      // Create new profile
      [updatedProfile] = await db.insert(profile)
        .values({ ...userProfile, userId: id })
        .returning();
    }

    return [updated, updatedProfile];
  }

  // Add this method to your storage interface
  async createOrUpdateProfile(userId: number, profileData: Partial<InsertProfile>): Promise<Profile> {
    // Check if profile exists
    const existingProfile = await db.select().from(profile).where(eq(profile.userId, userId));

    if (existingProfile.length > 0) {
      // Update existing profile
      return (await db.update(profile)
        .set(profileData)
        .where(eq(profile.userId, userId))
        .returning())[0];
    } else {
      // Create new profile
      return (await db.insert(profile)
        .values([{
          userId,
          ...profileData,
        }])
        .returning())[0];
    }
  }

  async getUsers(id: number): Promise<User[]> {
    return await db.select().from(users).where(ne(users.id, id));
  }

  /** Sets a new (already hashed) password. */
  async updateUserPassword(id: number, hashedPassword: string): Promise<User | undefined> {
    const [updated] = await db.update(users).set({ password: hashedPassword }).where(eq(users.id, id)).returning();
    return updated;
  }

  async updateUseRole(
    id: number,
    role: "admin" | "organizer" | "vendor" | "customer",
    // role: any,
  ): Promise<User | undefined> {
    const [updated] = await db
      .update(users)
      .set({ role })
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  async updateUserStatus(
    id: number,
    status: "active" | "inactive"
  ): Promise<User | undefined> {
    const [updated] = await db
      .update(users)
      .set({ status })
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  // Event operations
  async getPaginatedEvents(
    page: number,
    pageSize: number,
    searchTerm?: string,
    startDate?: string,
    endDate?: string,
    sortBy?: string,
    sortOrder?: string
  ): Promise<{ events: Event[]; total: number }> {
    const offset = (page - 1) * pageSize;

    // Collect every filter and apply them together. Calling .where() twice in Drizzle replaces the
    // earlier condition, which used to drop the approved/not-archived filter when searching.
    const conditions = [eq(events.archived, false), eq(events.approved, true)];

    if (searchTerm) {
      conditions.push(
        or(
          ilike(events.name, `%${searchTerm}%`),
          ilike(events.location, `%${searchTerm}%`),
          ilike(events.city, `%${searchTerm}%`)
        )!
      );
    }

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      start.setUTCHours(0, 0, 0, 0);
      end.setUTCHours(23, 59, 59, 999);
      conditions.push(
        or(
          between(events.startDate, start, end),
          between(events.endDate, start, end)
        )!
      );
    }

    if (sortBy === "week") {
      const now = new Date();
      const nextWeek = new Date();
      nextWeek.setDate(now.getDate() + 7);
      conditions.push(between(events.startDate, now, nextWeek));
    }

    const where = and(...conditions);

    // "newest" and "popular" both sort by id for now; there is no popularity metric yet.
    const [eventsList, total] = await Promise.all([
      db.select().from(events).where(where)
        .orderBy(desc(events.id))
        .limit(pageSize)
        .offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(events).where(where),
    ]);

    return { events: eventsList, total: total[0].count };
  }

  async getEvents(): Promise<Event[]> {
    return await db.select().from(events).where(eq(events.archived, false)).orderBy(desc(events.id));
  }

  async getEvent(id: number): Promise<Event | undefined> {
    const [event] = await db.select().from(events)
      .where(eq(events.id, id));
    return event;
  }

    async getActiveEvent(id: number): Promise<Event | undefined> {
    const [event] = await db.select().from(events)
      .where(and(eq(events.archived, false), eq(events.id, id)));
    return event;
  }

  async getEventIdByProductId(productId: number): Promise<number | undefined> {
    const [stall] = await db.select({ eventId: stalls.eventId }).from(products).innerJoin(stalls, eq(stalls.id, products.stallId)).where(eq(products.id, productId));
    return stall?.eventId;
  }

  async getCityEvent(city: string): Promise<any[]> {
    // First get all events for the city
    const eventResults = await db.select()
      .from(events)
      .where(and(eq(events.archived, false), eq(lower(events.city), city.toLowerCase())));

    if (eventResults.length === 0) return [];

    // For each event, get its products
    const eventsWithProducts = await Promise.all(
      eventResults.map(async (event) => {
        const productsResults = await db.select({ products })
          .from(products)
          .innerJoin(stalls, eq(stalls.id, products.stallId))
          .where(eq(stalls.eventId, event.id));

        return {
          ...event,
          products: productsResults
        };
      })
    );

    return eventsWithProducts;
  }

  async createEvent(insertEvent: InsertEvent): Promise<Event> {
    const [event] = await db.insert(events).values(insertEvent).returning();
    return event;
  }

  async getCategoryEvent(category: string): Promise<any[]> {
    // First get all events for the category
    const eventResults = await db.select()
      .from(events)
      .where(and(eq(events.archived, false), eq(lower(events.eventCategory), category.toLowerCase())));

    if (eventResults.length === 0) return [];

    // For each event, get its products
    const eventsWithProducts = await Promise.all(
      eventResults.map(async (event) => {
        const productsResults = await db.select({ products })
          .from(products)
          .innerJoin(stalls, eq(stalls.id, products.stallId))
          .where(eq(stalls.eventId, event.id));

        return {
          ...event,
          products: productsResults
        };
      })
    );

    return eventsWithProducts;
  }

  async updateEvent(id: number, event: Partial<Event>): Promise<Event | undefined> {
    const [updated] = await db
      .update(events)
      .set(event)
      .where(eq(events.id, id))
      .returning();
    return updated;
  }

  async deleteEvent(id: number): Promise<boolean> {
    const [deleted] = await db
      .delete(events)
      .where(eq(events.id, id))
      .returning();
    return !!deleted;
  }

  // Stall operations
  async getStalls(): Promise<Stall[]> {
    return await db.select().from(stalls).where(eq(stalls.archived, false)).orderBy(desc(stalls.id));
  }

  async getStallsByEvent(eventId: number): Promise<Stall[]> {
    const stallsWithProducts = await db
      .select({
        id: stalls.id,
        name: stalls.name,
        description: stalls.description,
        location: stalls.location,
        imageUrl: stalls.imageUrl,
        vendorId: stalls.vendorId,
        eventId: stalls.eventId,
        approved: stalls.approved,
        products: products
      })
      .from(stalls)
      .leftJoin(products, eq(products.stallId, stalls.id))
      .where(and(eq(stalls.archived, false), eq(stalls.eventId, eventId)))
      .orderBy(stalls.id);

    // Group products by stall
    const groupedStalls = stallsWithProducts.reduce((acc, curr) => {
      const stall = acc.find(s => s.id === curr.id);
      if (!stall) {
        acc.push({
          ...curr,
          products: curr.products ? [curr.products] : []
        });
      } else if (curr.products) {
        stall.products.push(curr.products);
      }
      return acc;
    }, [] as any[]);

    return groupedStalls;
  }

  async getStall(id: number): Promise<Stall | undefined> {
    const [stall] = await db.select().from(stalls).where(eq(stalls.id, id));
    return stall;
  }

  async createStall(insertStall: InsertStall): Promise<Stall> {
    const [stall] = await db.insert(stalls).values(insertStall).returning();
    return stall;
  }

  async updateStall(id: number, stall: Partial<Stall>): Promise<Stall | undefined> {
    const [updated] = await db
      .update(stalls)
      .set(stall)
      .where(eq(stalls.id, id))
      .returning();
    return updated;
  }

  async deleteStall(id: number): Promise<boolean> {
    const [deleted] = await db
      .delete(stalls)
      .where(eq(stalls.id, id))
      .returning();
    return !!deleted;
  }

  // Product operations
  // paginate products
  async getPaginatedProducts(
    page: number,
    pageSize: number,
    searchTerm?: string,
    startDate?: string,
    endDate?: string,
    category?: string,
    minPrice?: number,
    maxPrice?: number,
    sortBy?: string,
    sortOrder?: string
  ): Promise<{ products: Product[]; total: number }> {
    const offset = (page - 1) * pageSize;

    // Collect every filter and apply them together (a second .where() would replace the first).
    const conditions = [eq(products.archived, false), eq(products.approved, true)];

    if (searchTerm) {
      conditions.push(ilike(products.name, `%${searchTerm}%`));
    }

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      // Set start to beginning of day and end to end of day
      start.setUTCHours(0, 0, 0, 0);
      end.setUTCHours(23, 59, 59, 999);
      // Products whose stall belongs to an event running in the date range
      conditions.push(
        inArray(
          products.stallId,
          db.select({ id: stalls.id })
            .from(stalls)
            .innerJoin(events, eq(events.id, stalls.eventId))
            .where(or(
              between(events.startDate, start, end),
              between(events.endDate, start, end)
            ))
        )
      );
    }

    if (category) {
      conditions.push(eq(products.category, category as Product["category"]));
    }

    if (minPrice !== undefined && !isNaN(minPrice)) {
      conditions.push(gte(products.price, minPrice));
    }
    if (maxPrice !== undefined && !isNaN(maxPrice)) {
      conditions.push(lte(products.price, maxPrice));
    }

    const where = and(...conditions);

    // Only allow sorting by known columns; sortBy used to be passed to SQL unchecked.
    const sortColumns = {
      id: products.id,
      name: products.name,
      price: products.price,
    } as const;
    const sortColumn = sortColumns[sortBy as keyof typeof sortColumns] ?? products.id;
    const orderBy = sortOrder?.toLowerCase() === "asc" ? asc(sortColumn) : desc(sortColumn);

    const [productsPaginates, total] = await Promise.all([
      db.select().from(products).where(where)
        .orderBy(orderBy)
        .limit(pageSize)
        .offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(products).where(where),
    ]);

    return { products: productsPaginates, total: total[0].count };
  }
  // Get all products
  async getProducts(): Promise<Product[]> {
    return await db.select().from(products).where(
      and(eq(products.archived, false), 
      eq(products.approved, true))
    ).orderBy(desc(products.id));
  }

  async getProductsAll(): Promise<Product[]> {
    return await db.select().from(products).where(
      and(eq(products.archived, false))
    ).orderBy(desc(products.id));
  }
//where(and(eq(products.id, id), eq(products.archived, false)));
  async getProductsFeatured(): Promise<ProductWithDetails[]> {
    return await db.select()
      .from(products)
      .where(and(eq(products.archived, false),eq(products.featured, true)))
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(events, eq(events.id, stalls.eventId))
      .orderBy(desc(products.id));
  }

  async getProductsForFeaturedManager(): Promise<ProductWithDetails[]> {
    return await db
      .select({
        ...products,
        stall: {
          id: stalls.id,
          name: stalls.name,
        },
        event: {
          id: events.id,
          name: events.name,
        },
      })
      .from(products)
      .where(eq(products.archived, false))
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(events, eq(events.id, stalls.eventId))
      .orderBy(desc(products.id));
  }

  async updateFeaturedProducts(productIds: number[], featured: boolean): Promise<void> {
    // First set all products to !featured
    await db.update(products).set({ featured: false }).where(eq(products.archived, false));

    // Then set selected to featured
    if (productIds.length > 0) {
      await db.update(products)
        .set({ featured: true })
        .where(inArray(products.id, productIds));
    }
  }

  // async updateProduct(
  //   id: number,
  //   product: Partial<Product>,
  // ): Promise<Product | undefined> {
  //   const [updated] = await db
  //     .update(products)
  //     .set(product)
  //     .where(eq(products.id, id))
  //     .returning();
  //   return updated;
  // }

  // async deleteProduct(id: number): Promise<boolean> {
  //   const [deleted] = await db
  //     .delete(products)
  //     .where(eq(products.id, id))
  //     .returning();
  //   return !!deleted;
  // }

  // Get single product with details
  async getProductDetails(id: number): Promise<ProductWithDetails | { error: string }> {
    const product = await db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        imageUrl: products.imageUrl,
        price: products.price,
        stock: products.stock,
        availableToDispatch: products.availableToDispatch,
        dispatchStock: products.dispatchStock,
        stallId: products.stallId,
        approved: products.approved,
        archived: products.archived,
        featured: products.featured,
        category: products.category,
        stall: {
          id: stalls.id,
          name: stalls.name,
          description: stalls.description,
          location: stalls.location,
          imageUrl: stalls.imageUrl,
          vendorId: stalls.vendorId,
          eventId: stalls.eventId,
          approved: stalls.approved,
          archived: stalls.archived,
        },
        event: {
          id: events.id,
          name: events.name,
          description: events.description,
          startDate: events.startDate,
          endDate: events.endDate,
          imageUrl: events.imageUrl,
          coverImageUrl: events.coverImageUrl,
          location: events.location,
          city: events.city,
          approved: events.approved,
          archived: events.archived,
        },
      })
      .from(products)
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(events, eq(events.id, stalls.eventId))
      .where(eq(products.id, id));

    if (!product) return { error: "Product not found" };
    return product[0];
  }

  async getProductsByRelative(id: number): Promise<Product[]> {
    const productStallId = await db
      .select({ stallId: products.stallId })
      .from(products)
      .where(and(eq(products.id, id), eq(products.archived, false)));

    if (!productStallId || productStallId.length === 0) return [];
    const stallId = productStallId[0]?.stallId;
    if (!stallId) return [];
    const relativeProducts = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.stallId, stallId),
          ne(products.id, id)
        )
      )
      .limit(4)
      .orderBy(asc(products.id));
    return relativeProducts;
  }

  async getProductsByStall(stallId: number): Promise<Product[]> {
    return await db
      .select()
      .from(products)
      .where(eq(products.stallId, stallId));
  }

  async getProduct(id: number): Promise<Product | undefined> {
    const [product] = await db
      .select()
      .from(products)
      // No approved filter: vendors must be able to load and edit products still awaiting approval.
      .where(and(eq(products.id, id), eq(products.archived, false)));
    return product;
  }

  async createProduct(insertProduct: InsertProduct): Promise<Product> {
    const [product] = await db
      .insert(products)
      .values(insertProduct)
      .returning();
    return product;
  }

  async updateProduct(
    id: number,
    product: Partial<Product>,
  ): Promise<Product | undefined> {
    const [updated] = await db
      .update(products)
      .set(product)
      .where(eq(products.id, id))
      .returning();
    return updated;
  }

  async deleteProduct(id: number): Promise<boolean> {
    const [deleted] = await db
      .delete(products)
      .where(eq(products.id, id))
      .returning();
    return !!deleted;
  }

  async getUserExistingOrderForProduct(userId: number, productId: number): Promise<any> {
      const orderResults = await db
        .select({ orderId: orders.id })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(
          and(
            eq(orders.user_id, userId),
            eq(orderItems.productId, productId),
            // eq(orders.status, "completed")
          )
        )
        .limit(1);
    return orderResults;
  }

  // Cart operations
  async getCartItems(userId?: number, cartToken?: string | null): Promise<CartItem[]> {
    if (userId && cartToken) {
      return await db
        .select()
        .from(cartItems)
        .where(or(
          eq(cartItems.userId, userId),
          eq(cartItems.cartToken, cartToken)
        ));
    } else if (userId && userId > 0 && !cartToken) {
      return await db
        .select()
        .from(cartItems)
        .where(eq(cartItems.userId, userId));
    } else if (cartToken) {
      return await db
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartToken, cartToken));
    }
    return [];
  }

  async addToCart(insertCartItem: InsertCartItem): Promise<CartItem> {
    return await db.transaction(async (tx) => {
      // Get product stock information
      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, insertCartItem.productId));

      if (!product) {
        throw new Error('Product not found');
      }

      // Check if the product already exists in the cart
      const existingItem = await tx
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.productId, insertCartItem.productId),
            insertCartItem.userId
              ? eq(cartItems.userId, insertCartItem.userId)
              : eq(cartItems.cartToken, insertCartItem.cartToken)
          )
        )
        .limit(1);

      const newQuantity = existingItem.length > 0
        ? existingItem[0].quantity + insertCartItem.quantity
        : insertCartItem.quantity;

      // Validate stock
      if (newQuantity > product.stock) {
        throw new Error(`Only ${product.stock} items available in stock`);
      }

      if (existingItem.length > 0) {
        // Update quantity of existing item
        const [updated] = await tx
          .update(cartItems)
          .set({
            quantity: newQuantity
          })
          .where(eq(cartItems.id, existingItem[0].id))
          .returning();
        return updated;
      } else {
        // Insert new item if it doesn't exist
        const [cartItem] = await tx
          .insert(cartItems)
          .values(insertCartItem)
          .returning();
        return cartItem;
      }
    });
  }

  // When user logs in, merge anonymous cart with user cart
  async mergeAnonymousCart(userId: number, cartToken: string | null): Promise<void> {
    await db.transaction(async (tx) => {
      // Get anonymous cart items
      const anonymousItems = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartToken, cartToken));

      // Update each item to associate with the user
      for (const item of anonymousItems) {
        // Get product stock information
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId));

        if (!product) {
          // Skip this item if product not found
          continue;
        }

        // Check if user already has this product in cart
        const existingItem = await tx
          .select()
          .from(cartItems)
          .where(and(
            eq(cartItems.userId, userId),
            eq(cartItems.productId, item.productId)
          ))
          .limit(1);

        if (existingItem.length > 0) {
          const newQuantity = existingItem[0].quantity + item.quantity;

          // Validate stock
          if (newQuantity > product.stock) {
            // If merged quantity exceeds stock, set to maximum available
            await tx
              .update(cartItems)
              .set({ quantity: product.stock })
              .where(eq(cartItems.id, existingItem[0].id));
          } else {
            // Update quantity of existing item
            await tx
              .update(cartItems)
              .set({ quantity: newQuantity })
              .where(eq(cartItems.id, existingItem[0].id));
          }

          // Delete anonymous item
          await tx
            .delete(cartItems)
            .where(eq(cartItems.id, item.id));
        } else {
          // Validate stock for anonymous item
          if (item.quantity > product.stock) {
            // If quantity exceeds stock, set to maximum available
            await tx
              .update(cartItems)
              .set({ 
                userId, 
                cartToken: null,
                quantity: product.stock 
              })
              .where(eq(cartItems.id, item.id));
          } else {
            // Associate anonymous item with user
            await tx
              .update(cartItems)
              .set({ userId, cartToken: null })
              .where(eq(cartItems.id, item.id));
          }
        }
      }
    });
  }

  async updateCartItem(
    id: number,
    quantity: number,
    userId?: number,
    cartToken?: string | null
  ): Promise<CartItem | undefined> {
    return await db.transaction(async (tx) => {
      // Get cart item and product information
      const [cartItem] = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.id, id));

      if (!cartItem) {
        throw new Error('Cart item not found');
      }

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, cartItem.productId));

      if (!product) {
        throw new Error('Product not found');
      }

      // Validate stock
      if (quantity > product.stock) {
        throw new Error(`Only ${product.stock} items available in stock`);
      }

      const [updated] = await tx
        .update(cartItems)
        .set({ quantity })
        .where(
          and(
            eq(cartItems.id, id),
            userId ? eq(cartItems.userId, userId) : eq(cartItems.cartToken, cartToken)
          )
        )
        .returning();
      return updated;
    });
  }

  async removeFromCart(
    id: number,
    userId?: number,
    cartToken?: string | null
  ): Promise<boolean> {
    const [deleted] = await db
      .delete(cartItems)
      .where(
        and(
          eq(cartItems.id, id),
          userId ? eq(cartItems.userId, userId) : eq(cartItems.cartToken, cartToken)
        )
      )
      .returning();
    return !!deleted;
  }

  /**
   * Creates an order from product IDs and quantities only. Prices, the coupon discount and the
   * total are worked out here from the database, never taken from the client.
   * Stock is reserved atomically so two buyers cannot take the last item twice.
   */
  async createOrder(insertOrder: any): Promise<Order> {
    // Merge duplicate lines and reject bad quantities before touching the database.
    const requested = new Map<number, number>();
    for (const item of Array.isArray(insertOrder.items) ? insertOrder.items : []) {
      const productId = Number(item?.productId);
      const quantity = Number(item?.quantity);
      if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0) {
        throw new OrderValidationError("Invalid item in your cart");
      }
      requested.set(productId, (requested.get(productId) ?? 0) + quantity);
    }
    if (requested.size === 0) {
      throw new OrderValidationError("Your cart is empty");
    }
    const productIds = Array.from(requested.keys());

    // Re-validate the coupon on the server; the client's discount is ignored.
    let coupon: Coupon | undefined;
    let couponProductIds = new Set<number>();
    if (insertOrder.couponCode) {
      const result = await this.validateCoupon(String(insertOrder.couponCode), productIds);
      if (!result.valid || !result.coupon) {
        throw new OrderValidationError(result.message || "Coupon cannot be applied");
      }
      coupon = result.coupon;
      couponProductIds = new Set(result.applicableProductIds ?? []);
    }

    try {
      return await db.transaction(async (tx) => {
        const productRows = await tx
          .select()
          .from(products)
          .where(inArray(products.id, productIds));
        const productById = new Map(productRows.map((p) => [p.id, p]));

        let subtotal = 0;
        let discountableSubtotal = 0;
        for (const [productId, quantity] of Array.from(requested)) {
          const product = productById.get(productId);
          if (!product || product.archived || !product.approved) {
            throw new OrderValidationError("A product in your cart is no longer available");
          }

          // Reserve stock only if enough is left at this moment.
          const [reserved] = await tx
            .update(products)
            .set({
              stock: sql<number>`${products.stock} - ${quantity}`,
              availableToDispatch: sql<number>`${products.availableToDispatch} + ${quantity}`,
            })
            .where(and(eq(products.id, productId), gte(products.stock, quantity)))
            .returning({ id: products.id });
          if (!reserved) {
            throw new OrderValidationError(`Not enough stock left for ${product.name}`);
          }

          subtotal += product.price * quantity;
          if (couponProductIds.has(productId)) {
            discountableSubtotal += product.price * quantity;
          }
        }

        // Same rounding as the checkout form, so the customer sees the amount they are charged.
        const discount = coupon
          ? Math.round((discountableSubtotal * coupon.discountPercentage) / 100)
          : 0;
        const total = subtotal - discount;

        const [order] = await tx
          .insert(orders)
          .values({
            user_id: insertOrder.user_id,
            fullName: insertOrder.fullName,
            phone: insertOrder.phone,
            total,
            status: "pending",
            paymentMethod: insertOrder.paymentMethod,
          })
          .returning();

        await tx.insert(orderItems).values(
          productIds.map((productId) => ({
            orderId: order.id,
            productId,
            quantity: requested.get(productId)!,
            price: productById.get(productId)!.price,
            couponId: coupon && couponProductIds.has(productId) ? coupon.id : null,
          }))
        );

        // A pending delivery status record for each distinct stall
        const distinctStallIds = Array.from(
          new Set(productRows.map((p) => p.stallId).filter(Boolean))
        ) as number[];
        if (distinctStallIds.length > 0) {
          await tx.insert(orderDeliveryStatus).values(
            distinctStallIds.map((stallId) => ({
              orderId: order.id,
              stallId,
              status: "pending" as const,
            }))
          );
        }

        // Clear cart if user is logged in
        if (insertOrder.user_id) {
          await tx
            .delete(cartItems)
            .where(eq(cartItems.userId, insertOrder.user_id));
        }

        return order;
      });
    } catch (error) {
      if (error instanceof OrderValidationError) throw error;
      console.error('Error creating order:', error);
      throw new Error('Failed to create order');
    }
  }

  async updateOrder(orderId: number, updateOrder: UpdateOrder): Promise<Order | undefined> {
    return (await db
      .update(orders)
      .set(updateOrder)
      .where(eq(orders.id, orderId))
      .returning())[0];
  }

  /**
   * Moves a still-pending order to `finalStatus`, gives its stock back and puts its items back in
   * the customer's cart. Only a pending order changes, so a paid or already released order is
   * never restocked twice. Returns true when this call released the order.
   */
  async releasePendingOrder(
    orderId: number,
    finalStatus: "cancelled" | "failed" | "expired"
  ): Promise<boolean> {
    try {
      return await db.transaction(async (tx) => {
        // The status condition makes this safe against a PayHere notification arriving at the same time.
        const [released] = await tx
          .update(orders)
          .set({ status: finalStatus })
          .where(and(eq(orders.id, orderId), eq(orders.status, "pending")))
          .returning();
        if (!released) return false;

        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, orderId));

        for (const item of items) {
          if (!item.productId) continue;
          await tx
            .update(products)
            .set({
              stock: sql<number>`${products.stock} + ${item.quantity}`,
              availableToDispatch: sql<number>`${products.availableToDispatch} - ${item.quantity}`,
            })
            .where(eq(products.id, item.productId));

          // Give the customer their cart back so they can try paying again.
          if (released.user_id) {
            const [existing] = await tx
              .select()
              .from(cartItems)
              .where(and(eq(cartItems.userId, released.user_id), eq(cartItems.productId, item.productId)))
              .limit(1);
            if (existing) {
              await tx
                .update(cartItems)
                .set({ quantity: existing.quantity + item.quantity })
                .where(eq(cartItems.id, existing.id));
            } else {
              await tx.insert(cartItems).values({
                userId: released.user_id,
                productId: item.productId,
                quantity: item.quantity,
              });
            }
          }
        }

        return true;
      });
    } catch (error) {
      console.error('Error releasing order:', error);
      throw new Error('Failed to release order');
    }
  }

  /**
   * Marks an order paid after a verified PayHere notification. If the order had already been
   * released (cancelled, failed or expired) its stock is taken again, because the money was taken.
   */
  async markOrderPaid(orderId: number, paymentId: string): Promise<Order | undefined> {
    return await db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId));
      if (!order) return undefined;
      if (order.status === "paid") return order;

      if (order.status !== "pending") {
        console.warn(`PayHere payment ${paymentId} arrived for order ${orderId} after it was ${order.status}; taking stock again.`);
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
        for (const item of items) {
          if (!item.productId) continue;
          await tx
            .update(products)
            .set({
              stock: sql<number>`${products.stock} - ${item.quantity}`,
              availableToDispatch: sql<number>`${products.availableToDispatch} + ${item.quantity}`,
            })
            .where(eq(products.id, item.productId));
        }
      }

      const [updated] = await tx
        .update(orders)
        .set({ status: "paid", paymentId })
        .where(eq(orders.id, orderId))
        .returning();
      return updated;
    });
  }

  /** Releases PayHere orders that stayed unpaid longer than the given number of minutes. */
  async expireStalePayhereOrders(olderThanMinutes: number): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60 * 1000);
    const stale = await db
      .select({ id: orders.id })
      .from(orders)
      .where(and(
        eq(orders.paymentMethod, "payhere"),
        eq(orders.status, "pending"),
        lt(orders.createdAt, cutoff)
      ));

    let expired = 0;
    for (const { id } of stale) {
      if (await this.releasePendingOrder(id, "expired")) expired++;
    }
    return expired;
  }

  // async getUserOrders(userId: number): Promise<Order[]> {
  async getUserOrders(userId: number): Promise<any[]> {
    return await db
      .select({
        id: orders.id,
        user_id: orders.user_id,
        fullName: orders.fullName,
        phone: orders.phone,
        // address: orders.address,
        total: orders.total,
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        createdAt: orders.createdAt,
        event: {
          id: events.id,
          name: events.name,
          description: events.description
        },
      })
      .from(orders)
      .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
      .leftJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(events, eq(events.id, stalls.eventId))
      .where(eq(orders.user_id, userId))
      .orderBy(desc(orders.createdAt));
  }

  /**
   * A customer's orders for the account page, newest first, each split by stall with the
   * stall's items, event and pickup status.
   */
  async getUserOrderDetails(userId: number) {
    const rows = await db
      .select({
        orderId: orders.id,
        total: orders.total,
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        createdAt: orders.createdAt,
        itemId: orderItems.id,
        quantity: orderItems.quantity,
        price: orderItems.price,
        productId: products.id,
        productName: products.name,
        imageUrl: products.imageUrl,
        stallId: stalls.id,
        stallName: stalls.name,
        stallLocation: stalls.location,
        eventId: events.id,
        eventName: events.name,
        eventLocation: events.location,
        eventCity: events.city,
        eventStart: events.startDate,
        eventEnd: events.endDate,
        pickupStatus: orderDeliveryStatus.status,
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .leftJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(events, eq(events.id, stalls.eventId))
      .leftJoin(
        orderDeliveryStatus,
        and(eq(orderDeliveryStatus.orderId, orders.id), eq(orderDeliveryStatus.stallId, stalls.id)),
      )
      .where(eq(orders.user_id, userId))
      .orderBy(desc(orders.createdAt), asc(orderItems.id));

    type StallGroup = {
      stall: { id: number | null; name: string | null; location: string | null };
      event: { id: number; name: string; location: string; city: string | null; startDate: Date; endDate: Date } | null;
      pickupStatus: "pending" | "ready" | "delivered" | null;
      items: { id: number; productId: number | null; name: string | null; imageUrl: string | null; quantity: number; price: number }[];
    };
    type OrderGroup = {
      id: number;
      total: number;
      status: string;
      paymentMethod: string;
      createdAt: Date | null;
      stalls: StallGroup[];
    };

    const byOrder = new Map<number, OrderGroup>();
    for (const r of rows) {
      let order = byOrder.get(r.orderId);
      if (!order) {
        order = { id: r.orderId, total: r.total, status: r.status, paymentMethod: r.paymentMethod, createdAt: r.createdAt, stalls: [] };
        byOrder.set(r.orderId, order);
      }
      let group = order.stalls.find((g) => g.stall.id === r.stallId);
      if (!group) {
        group = {
          stall: { id: r.stallId, name: r.stallName, location: r.stallLocation },
          event: r.eventId
            ? { id: r.eventId, name: r.eventName!, location: r.eventLocation!, city: r.eventCity, startDate: r.eventStart!, endDate: r.eventEnd! }
            : null,
          pickupStatus: r.pickupStatus,
          items: [],
        };
        order.stalls.push(group);
      }
      group.items.push({ id: r.itemId, productId: r.productId, name: r.productName, imageUrl: r.imageUrl, quantity: r.quantity, price: r.price });
    }
    return Array.from(byOrder.values());
  }

  async getOrder(order_id: number): Promise<Order[]> {
    const orderWithItems = await db
      .select({
        id: orders.id,
        user_id: orders.user_id,
        fullName: orders.fullName,
        phone: orders.phone,
        // address: orders.address,
        total: orders.total,
        status: orders.status,
        paymentMethod: orders.paymentMethod,
        createdAt: orders.createdAt,
        items: {
          id: orderItems.id,
          quantity: orderItems.quantity,
          price: orderItems.price,
          product: {
            id: products.id as unknown as number,
            name: products.name as unknown as string,
            description: products.description as unknown as string,
            imageUrl: products.imageUrl as unknown as string,
            stall: {
              id: stalls.id as unknown as number,
              name: stalls.name as unknown as string,
            }
          },
          coupon: {
            id: coupons.id as unknown as number,
            code: coupons.code as unknown as string,
            discountPercentage: coupons.discountPercentage as unknown as number,
          }
        }
      })
      .from(orders)
      .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
      .leftJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(stalls, eq(stalls.id, products.stallId))
      .leftJoin(coupons, eq(coupons.id, orderItems.couponId))
      .where(eq(orders.id, order_id));

    // Group items by order
    const groupedOrders = orderWithItems.reduce((acc, curr) => {
      const order = acc.find(o => o.id === curr.id);
      if (!order) {
        acc.push({
          ...curr,
          items: curr.items ? [curr.items] : []
        });
      } else if (curr.items) {
        order.items.push(curr.items);
      }
      return acc;
    }, [] as any[]);

    return groupedOrders;
  }

  async getStallOrder(orderId: number, stallId: number): Promise<any> {
    const stallOrderItems = await db
      .select({
        order: orders,
        items: {
          id: orderItems.id,
          quantity: orderItems.quantity,
          price: orderItems.price,
          product: products,
          deliveryStatus: orderDeliveryStatus
        }
      })
      .from(orders)
      .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
      .leftJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(orderDeliveryStatus, and(
        eq(orderDeliveryStatus.orderId, orders.id),
        eq(orderDeliveryStatus.stallId, stallId)
      ))
      .where(and(
        eq(orders.id, orderId),
        eq(products.stallId, stallId)
      ));

    return stallOrderItems;
  }

  async updateDeliveryStatus(
    orderId: number,
    stallId: number,
    status: 'pending' | 'ready' | 'delivered',
    notes?: string
  ): Promise<any> {
    const [existing] = await db
      .select()
      .from(orderDeliveryStatus)
      .where(and(
        eq(orderDeliveryStatus.orderId, orderId),
        eq(orderDeliveryStatus.stallId, stallId)
      ));

    // Only update stock if status is changing to 'delivered' and it wasn't already delivered
    const wasAlreadyDelivered = existing?.status === 'delivered';
    if (status === 'delivered' && !wasAlreadyDelivered) {
      // Get order items only for this specific stall
      const itemsForStall = await db
        .select({
          productId: orderItems.productId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .innerJoin(products, eq(products.id, orderItems.productId))
        .where(and(
          eq(orderItems.orderId, orderId),
          eq(products.stallId, stallId)
        ));

      if (itemsForStall.length > 0) {
        await db.transaction(async (tx) => {
          for (const item of itemsForStall) {
            await tx
              .update(products)
              .set({
                availableToDispatch: sql<number>`${products.availableToDispatch} - ${item.quantity}`,
                dispatchStock: sql<number>`${products.dispatchStock} + ${item.quantity}`,
              })
              .where(eq(products.id, item.productId));
          }
        });
      }
    }

    if (existing) {
      return (await db
        .update(orderDeliveryStatus)
        .set({ status, notes, updatedAt: new Date() })
        .where(eq(orderDeliveryStatus.id, existing.id))
        .returning())[0];
    }

    return (await db
      .insert(orderDeliveryStatus)
      .values({ orderId, stallId, status, notes })
      .returning())[0];
  }

  async getDispatchEmail(orderId: number, stallId: number): Promise<any> {
    const rows = await db
      .select({
        email: users.email,
        customerName: orders.fullName,
        orderId: orders.id,
        notes: orderDeliveryStatus.notes,
        productName: products.name,
        quantity: orderItems.quantity,
        price: orderItems.price,
      })
      .from(orders)
      .innerJoin(users, eq(users.id, orders.user_id))
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(orderDeliveryStatus, and(
        eq(orderDeliveryStatus.orderId, orders.id),
        eq(orderDeliveryStatus.stallId, stallId)
      ))
      .where(and(eq(orders.id, orderId), eq(products.stallId, stallId)));

    if (!rows.length) return undefined;

    const first = rows[0];
    return {
      email: first.email,
      customerName: first.customerName,
      orderId: first.orderId,
      notes: first.notes,
      items: rows.map((row) => ({
        name: row.productName,
        quantity: row.quantity,
        price: row.price,
      })),
    };
  }

  // Vendor: list distinct events where vendor has stalls
  async getVendorEvents(vendorId: number): Promise<Event[]> {
    const rows = await db
      .select({
        id: events.id,
        name: events.name,
        description: events.description,
        startDate: events.startDate,
        endDate: events.endDate,
        imageUrl: events.imageUrl,
        approved: events.approved,
        archived: events.archived,
      })
      .from(events)
      .innerJoin(stalls, eq(stalls.eventId, events.id))
      .where(and(eq(stalls.vendorId, vendorId), eq(events.archived, false)))
      .orderBy(desc(events.startDate));

    // Distinct by event id
    const seen = new Set<number>();
    const unique = rows.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; });
    return unique as any;
  }

  // Vendor: stalls by event
  async getVendorEventStalls(vendorId: number, eventId: number): Promise<Stall[]> {
    return await db
      .select()
      .from(stalls)
      .where(and(eq(stalls.vendorId, vendorId), eq(stalls.eventId, eventId), eq(stalls.archived, false)))
      .orderBy(asc(stalls.id));
  }

  // Vendor: orders for a specific stall (with items limited to that stall)
  async getVendorStallOrders(stallId: number): Promise<any[]> {
    const rows = await db
      .select({
        order: {
          id: orders.id,
          user_id: orders.user_id,
          total: orders.total,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          createdAt: orders.createdAt,
        },
        item: {
          id: orderItems.id,
          quantity: orderItems.quantity,
          price: orderItems.price,
        },
        product: {
          id: products.id,
          name: products.name,
          stallId: products.stallId,
        }
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .where(eq(products.stallId, stallId))
      .orderBy(desc(orders.createdAt));

    // Group items by order
    const byOrder = new Map<number, any>();
    for (const r of rows) {
      const o = r.order.id;
      if (!byOrder.has(o)) {
        byOrder.set(o, { ...r.order, items: [] as any[] });
      }
      byOrder.get(o).items.push({ ...r.item, product: r.product });
    }
    return Array.from(byOrder.values());
  }

  // Vendor: orders for an event across all vendor stalls
  async getVendorEventOrders(vendorId: number, eventId: number): Promise<any[]> {
    const rows = await db
      .select({
        order: {
          id: orders.id,
          user_id: orders.user_id,
          total: orders.total,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          createdAt: orders.createdAt,
        },
        item: {
          id: orderItems.id,
          quantity: orderItems.quantity,
          price: orderItems.price,
          notes: orderDeliveryStatus.notes,
          deliveryStatus: orderDeliveryStatus.status,
        },
        product: {
          id: products.id,
          name: products.name,
          stallId: products.stallId,
        },
        stall: {
          id: stalls.id,
          name: stalls.name,
        }
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .innerJoin(stalls, eq(stalls.id, products.stallId))
      // Match delivery status per order AND stall; joining on the order alone repeated every item
      // once per stall in the order.
      .leftJoin(orderDeliveryStatus, and(
        eq(orderDeliveryStatus.orderId, orders.id),
        eq(orderDeliveryStatus.stallId, stalls.id)
      ))
      .where(and(eq(stalls.vendorId, vendorId), eq(stalls.eventId, eventId)))
      .orderBy(desc(orders.createdAt));

    const byOrder = new Map<number, any>();
    for (const r of rows) {
      const o = r.order.id;
      if (!byOrder.has(o)) {
        byOrder.set(o, { ...r.order, items: [] as any[], stalls: new Set<number>() });
      }
      byOrder.get(o).items.push({ ...r.item, product: r.product, stall: r.stall });
      byOrder.get(o).stalls.add(r.stall.id);
    }
    return Array.from(byOrder.values()).map(o => ({ ...o, stalls: Array.from(o.stalls) }));
  }

  // Vendor: sales aggregates for event
  async getVendorEventSales(vendorId: number, eventId: number): Promise<{
    event: Event;
    totals: { revenue: number; orders: number; items: number };
    byStall: Array<{ stallId: number; stallName: string; revenue: number; orders: number; items: number }>;
    byDay: Array<{ day: Date; revenue: number; orders: number }>
  }> {
    const [event] = await db.select().from(events).where(eq(events.id, eventId));

    // Per item revenue rows
    const rows = await db
      .select({
        orderId: orders.id,
        createdAt: orders.createdAt,
        stallId: stalls.id,
        stallName: stalls.name,
        revenue: sql<number>`(${orderItems.price} * ${orderItems.quantity})`,
        items: orderItems.quantity,
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .innerJoin(stalls, eq(stalls.id, products.stallId))
      .where(and(eq(stalls.vendorId, vendorId), eq(stalls.eventId, eventId)));

    // Totals
    let totalRevenue = 0;
    const orderSet = new Set<number>();
    let totalItems = 0;
    for (const r of rows) {
      totalRevenue += r.revenue;
      totalItems += r.items;
      orderSet.add(r.orderId);
    }

    // By stall
    const stallMap = new Map<number, { stallId: number; stallName: string; revenue: number; orders: Set<number>; items: number }>();
    for (const r of rows) {
      const s = stallMap.get(r.stallId) || { stallId: r.stallId, stallName: r.stallName, revenue: 0, orders: new Set<number>(), items: 0 };
      s.revenue += r.revenue;
      s.items += r.items;
      s.orders.add(r.orderId);
      stallMap.set(r.stallId, s);
    }
    const byStall = Array.from(stallMap.values()).map(s => ({ stallId: s.stallId, stallName: s.stallName, revenue: s.revenue, orders: s.orders.size, items: s.items }));

    // By day
    const dayMap = new Map<string, { day: Date; revenue: number; orders: Set<number> }>();
    for (const r of rows) {
      const dayStr = new Date(r.createdAt as any).toISOString().slice(0, 10);
      const entry = dayMap.get(dayStr) || { day: new Date(dayStr), revenue: 0, orders: new Set<number>() };
      entry.revenue += r.revenue;
      entry.orders.add(r.orderId);
      dayMap.set(dayStr, entry);
    }
    const byDay = Array.from(dayMap.values()).map(d => ({ day: d.day, revenue: d.revenue, orders: d.orders.size }));

    return {
      event: event as Event,
      totals: { revenue: totalRevenue, orders: orderSet.size, items: totalItems },
      byStall,
      byDay,
    };
  }

  async createVendorApplication(data: InsertVendorApplication & { userId?: number | null }): Promise<VendorApplication> {
    const [row] = await db
      .insert(vendorApplications)
      .values({ ...data, eventId: data.eventId ?? null, note: data.note || null, userId: data.userId ?? null })
      .returning();
    return row;
  }

  async createContactMessage(data: InsertContactMessage & { userId?: number | null }): Promise<ContactMessage> {
    const [row] = await db
      .insert(contactMessages)
      .values({ ...data, orderNumber: data.orderNumber || null, userId: data.userId ?? null })
      .returning();
    return row;
  }

  async getContactMessages(): Promise<ContactMessage[]> {
    return await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
  }

  async getVendorApplications(): Promise<VendorApplication[]> {
    return await db.select().from(vendorApplications).orderBy(desc(vendorApplications.createdAt));
  }

  /** Emails were not always saved lowercased, so compare without case. */
  async findUserByEmailInsensitive(email: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`)
      .limit(1);
    return user;
  }

  /** An application from this email that is still waiting (new or contacted), if any. */
  async findOpenVendorApplication(email: string): Promise<VendorApplication | undefined> {
    const [row] = await db
      .select()
      .from(vendorApplications)
      .where(
        and(
          sql`lower(${vendorApplications.email}) = ${email.trim().toLowerCase()}`,
          inArray(vendorApplications.status, ["new", "contacted"]),
        ),
      )
      .orderBy(desc(vendorApplications.createdAt))
      .limit(1);
    return row;
  }

  async getVendorApplication(id: number): Promise<VendorApplication | undefined> {
    const [row] = await db.select().from(vendorApplications).where(eq(vendorApplications.id, id));
    return row;
  }

  async updateVendorApplication(
    id: number,
    data: Partial<Pick<VendorApplication, "status" | "userId">>,
  ): Promise<VendorApplication | undefined> {
    const [row] = await db.update(vendorApplications).set(data).where(eq(vendorApplications.id, id)).returning();
    return row;
  }

  /**
   * The account an application belongs to: the user who was logged in when applying,
   * otherwise the user whose email matches.
   */
  async findApplicantAccount(application: Pick<VendorApplication, "userId" | "email">): Promise<User | undefined> {
    if (application.userId) {
      const [user] = await db.select().from(users).where(eq(users.id, application.userId));
      if (user) return user;
    }
    return this.findUserByEmailInsensitive(application.email);
  }

  /** Applications for the admin screen, each with its event name and matching account. */
  async getVendorApplicationsForAdmin() {
    const rows = await db
      .select({ application: vendorApplications, eventName: events.name })
      .from(vendorApplications)
      .leftJoin(events, eq(vendorApplications.eventId, events.id))
      .orderBy(desc(vendorApplications.createdAt));
    if (!rows.length) return [];

    const ids = Array.from(new Set(rows.map((r) => r.application.userId).filter((id): id is number => !!id)));
    const emails = Array.from(new Set(rows.map((r) => r.application.email.toLowerCase())));
    const accounts = await db
      .select({ id: users.id, username: users.username, email: users.email, role: users.role, status: users.status })
      .from(users)
      .where(
        or(
          ids.length ? inArray(users.id, ids) : sql`false`,
          inArray(sql<string>`lower(${users.email})`, emails),
        ),
      );
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const byEmail = new Map(accounts.map((a) => [a.email.toLowerCase(), a]));

    return rows.map(({ application, eventName }) => ({
      ...application,
      eventName,
      account:
        (application.userId ? byId.get(application.userId) : undefined) ??
        byEmail.get(application.email.toLowerCase()) ??
        null,
    }));
  }

  async createSubscriber(email: string): Promise<Subscriber[] | any> {
    const existingSubscriber = await db
      .select()
      .from(subscribers)
      .where(eq(subscribers.email, email));

    if (existingSubscriber.length > 0) {
      throw new Error('User email already subscribed');
    }

    return await db.insert(subscribers).values({ email }).returning();
  }

  // Get all vendor orders grouped hierarchically: Event -> Stall -> Order
  // Each order has items with quantities, totals, payment & dispatch status
  async getVendorOrdersGrouped(vendorId: number): Promise<Array<{
    event: Event;
    stalls: Array<{
      stall: Stall;
      orders: Array<{
        id: number;
        total: number;
        status: string;        // order payment/status (e.g. pending/paid/delivered)
        paymentMethod: string;
        createdAt: Date;
        items: Array<{ id: number; name: string; quantity: number; price: number; productId: number; imageUrl?: string }>;
        itemsQuantity: number;
        deliveryStatus: 'pending' | 'ready' | 'delivered' | null;
        deliveryNotes: string | null;
      }>;
      totals: { revenue: number; orders: number; items: number };
    }>;
    totals: { revenue: number; orders: number; items: number };
  }>> {
    // 1. Get ALL order rows for THIS VENDOR ONLY (via his stalls)
    //    (Events that have never had any orders simply won't appear here.)
    const rows = await db
      .select({
        // Event
        eventId: events.id,
        eventName: events.name,
        eventDescription: events.description,
        eventStartDate: events.startDate,
        eventEndDate: events.endDate,
        eventImageUrl: events.imageUrl,
        eventApproved: events.approved,
        eventArchived: events.archived,
        eventVendorId: events.vendorId,
        eventLocation: events.location,
        eventCity: events.city,
        // Stall
        stallId: stalls.id,
        stallName: stalls.name,
        stallDescription: stalls.description,
        stallLocation: stalls.location,
        stallVendorId: stalls.vendorId,
        stallEventId: stalls.eventId,
        // Order
        orderId: orders.id,
        orderTotal: orders.total,
        orderStatus: orders.status,
        orderPaymentMethod: orders.paymentMethod,
        orderCreatedAt: orders.createdAt,
        // Order items + product
        itemId: orderItems.id,
        quantity: orderItems.quantity,
        price: orderItems.price,
        productId: products.id,
        productName: products.name,
        productImageUrl: products.imageUrl,
        // Delivery status per order+stall
        deliveryStatus: orderDeliveryStatus.status,
        deliveryNotes: orderDeliveryStatus.notes,
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .innerJoin(stalls, eq(stalls.id, products.stallId))
      .innerJoin(events, eq(events.id, stalls.eventId))
      .leftJoin(orderDeliveryStatus, and(
        eq(orderDeliveryStatus.orderId, orders.id),
        eq(orderDeliveryStatus.stallId, stalls.id)
      ))
      .where(eq(stalls.vendorId, vendorId))
      .orderBy(desc(orders.createdAt));

    if (rows.length === 0) {
      return [];
    }

    // 2. Group: eventId -> stallId -> orderId -> items
    type OrderGroup = {
      id: number;
      total: number;
      status: string;
      paymentMethod: string;
      createdAt: Date;
      items: any[];
      itemsQuantity: number;
      deliveryStatus: any;
      deliveryNotes: any;
      stallSubtotal: number;
    };
    type StallGroup = {
      stall: any;
      orderMap: Map<number, OrderGroup>;
    };
    type EventGroup = {
      event: any;
      stallMap: Map<number, StallGroup>;
    };

    const eventMap = new Map<number, EventGroup>();

    for (const r of rows as any[]) {
      // --- Build / fetch Event bucket ---
      if (!eventMap.has(r.eventId)) {
        eventMap.set(r.eventId, {
          event: {
            id: r.eventId,
            name: r.eventName,
            description: r.eventDescription,
            startDate: r.eventStartDate,
            endDate: r.eventEndDate,
            imageUrl: r.eventImageUrl,
            approved: r.eventApproved,
            archived: r.eventArchived,
            vendorId: r.eventVendorId,
            location: r.eventLocation,
            city: r.eventCity,
          },
          stallMap: new Map(),
        });
      }
      const evGroup = eventMap.get(r.eventId)!;

      // --- Build / fetch Stall bucket ---
      if (!evGroup.stallMap.has(r.stallId)) {
        evGroup.stallMap.set(r.stallId, {
          stall: {
            id: r.stallId,
            name: r.stallName,
            description: r.stallDescription,
            location: r.stallLocation,
            vendorId: r.stallVendorId,
            eventId: r.stallEventId,
          },
          orderMap: new Map(),
        });
      }
      const stallGroup = evGroup.stallMap.get(r.stallId)!;

      // --- Build / fetch Order bucket ---
      if (!stallGroup.orderMap.has(r.orderId)) {
        stallGroup.orderMap.set(r.orderId, {
          id: r.orderId,
          total: r.orderTotal,
          status: r.orderStatus,
          paymentMethod: r.orderPaymentMethod,
          createdAt: r.orderCreatedAt,
          items: [],
          itemsQuantity: 0,
          deliveryStatus: r.deliveryStatus ?? null,
          deliveryNotes: r.deliveryNotes ?? null,
          stallSubtotal: 0,
        });
      }
      const orderGroup = stallGroup.orderMap.get(r.orderId)!;

      const lineTotal = Number(r.price) * Number(r.quantity);
      orderGroup.stallSubtotal += lineTotal;
      orderGroup.itemsQuantity += Number(r.quantity);
      orderGroup.items.push({
        id: r.itemId,
        productId: r.productId,
        name: r.productName,
        imageUrl: r.productImageUrl,
        quantity: r.quantity,
        price: r.price,
        lineTotal,
      });

      // Delivery status is per (stall, order) — same for all rows of same combo
      if (r.deliveryStatus) {
        orderGroup.deliveryStatus = r.deliveryStatus;
        orderGroup.deliveryNotes = r.deliveryNotes;
      }
    }

    // 3. Collapse maps into arrays, compute stall/event totals
    const result: any[] = [];
    for (const evGroup of eventMap.values()) {
      let eventRevenue = 0;
      let eventOrders = 0;
      let eventItems = 0;

      const stallsArr: any[] = [];
      for (const stallGroup of evGroup.stallMap.values()) {
        let stallRevenue = 0;
        let stallOrders = 0;
        let stallItems = 0;

        const ordersArr: any[] = [];
        for (const order of stallGroup.orderMap.values()) {
          stallRevenue += order.stallSubtotal;
          stallOrders += 1;
          stallItems += order.itemsQuantity;

          ordersArr.push({
            id: order.id,
            total: order.stallSubtotal,
            orderGrandTotal: order.total,
            status: order.status,
            paymentMethod: order.paymentMethod,
            createdAt: order.createdAt,
            items: order.items,
            itemsQuantity: order.itemsQuantity,
            deliveryStatus: order.deliveryStatus,
            deliveryNotes: order.deliveryNotes,
          });
        }

        // Skip stalls that somehow have 0 orders (safety filter)
        if (stallOrders === 0) continue;

        eventRevenue += stallRevenue;
        eventOrders += stallOrders;
        eventItems += stallItems;

        stallsArr.push({
          stall: stallGroup.stall,
          // Newest orders first
          orders: ordersArr.sort(
            (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
          ),
          totals: {
            revenue: stallRevenue,
            orders: stallOrders,
            items: stallItems,
          },
        });
      }

      // Skip events that somehow have 0 stalls/orders (safety filter)
      if (stallsArr.length === 0 || eventOrders === 0) continue;

      result.push({
        event: evGroup.event,
        // Stalls sorted alphabetically by name
        stalls: stallsArr.sort((a, b) =>
          a.stall.name.localeCompare(b.stall.name),
        ),
        totals: {
          revenue: eventRevenue,
          orders: eventOrders,
          items: eventItems,
        },
      });
    }

    // Sort events: newest first (by end_date desc, then start_date desc)
    result.sort((a, b) => {
      const aDate = +new Date(a.event.endDate || a.event.startDate || 0);
      const bDate = +new Date(b.event.endDate || b.event.startDate || 0);
      return bDate - aDate;
    });

    return result;
  }

  // Get archived events
  async getArchivedEvents(): Promise<Event[]> {
    return await db
      .select()
      .from(events)
      .where(eq(events.archived, true))
      .orderBy(desc(events.endDate));
  }

  // Get archived stalls
  async getArchivedStalls(): Promise<Stall[]> {
    return await db
      .select()
      .from(stalls)
      .where(eq(stalls.archived, true))
      .orderBy(desc(stalls.id));
  }

  // Get archived products
  async getArchivedProducts(): Promise<Product[]> {
    return await db
      .select()
      .from(products)
      .where(eq(products.archived, true))
      .orderBy(desc(products.id));
  }

  // Archive expired events, stalls, and products
  async archiveExpiredEvents(): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // First, get all expired events that aren't already archived
    const expiredEvents = await db
      .select({
        id: events.id,
        imageUrl: events.imageUrl
      })
      .from(events)
      .where(
        and(
          lte(events.endDate, today),
          eq(events.archived, false)
        )
      );

    if (expiredEvents.length === 0) {
      return 0;
    }

    const eventIds = expiredEvents.map(event => event.id);

    // Delete event images
    for (const event of expiredEvents) {
      if (event.imageUrl && event.imageUrl !== '/images/default-event.png') {
        try {
          const imagePath = path.join(process.cwd(), 'client', '.next', 'server', 'uploads', path.basename(event.imageUrl));
          await fs.promises.unlink(imagePath);
        } catch (error) {
          console.error(`Failed to delete event image: ${event.imageUrl}`, error);
        }
      }
    }

    // Archive the events
    await db
      .update(events)
      .set({ 
        archived: true, 
        imageUrl: ''
      })
      .where(inArray(events.id, eventIds));

    // Get stalls for these events
    const stallsToArchive = await db
      .select({
        id: stalls.id,
        imageUrl: stalls.imageUrl
      })
      .from(stalls)
      .innerJoin(events, eq(events.id, stalls.eventId))
      .where(
        and(
          inArray(events.id, eventIds),
          eq(stalls.archived, false)
        )
      );

    if (stallsToArchive.length > 0) {
      const stallIds = stallsToArchive.map(stall => stall.id);

      // Delete stall images
      for (const stall of stallsToArchive) {
        if (stall.imageUrl && stall.imageUrl !== '/images/default-stall.png') {
          try {
            const imagePath = path.join(process.cwd(), 'client', '.next', 'server', 'uploads', path.basename(stall.imageUrl));
            await fs.promises.unlink(imagePath);
          } catch (error) {
            console.error(`Failed to delete stall image: ${stall.imageUrl}`, error);
          }
        }
      }

      // Archive the stalls
      await db
        .update(stalls)
        .set({ archived: true })
        .where(inArray(stalls.id, stallIds));

      // Get and archive products in these stalls
      const productsToArchive = await db
        .select({
          id: products.id,
          imageUrl: products.imageUrl
        })
        .from(products)
        .where(
          and(
            inArray(products.stallId, stallIds),
            eq(products.archived, false)
          )
        );

      // Delete product images
      for (const product of productsToArchive) {
        if (product.imageUrl && product.imageUrl !== '/images/default-product.png') {
          try {
            const imagePath = path.join(process.cwd(), 'client', '.next', 'server', 'uploads', 'products', path.basename(product.imageUrl));
            await fs.promises.unlink(imagePath);
          } catch (error) {
            console.error(`Failed to delete product image: ${product.imageUrl}`, error);
          }
        }
      }

      // Archive the products
      await db
        .update(products)
        .set({ archived: true })
        .where(
          and(
            inArray(products.stallId, stallIds),
            eq(products.archived, false)
          )
        );
    }

    return eventIds.length;
  }

  // System Settings Methods
  async getSystemSetting(key: string): Promise<string | null> {
    const setting = await db
      .select()
      .from(system_settings)
      .where(eq(system_settings.key, key));
    return setting[0]?.value ?? null;
  }

  async setSystemSetting(key: string, value: string, description?: string): Promise<void> {
    await db
      .insert(system_settings)
      .values({ key, value, description })
      .onConflictDoUpdate({
        target: system_settings.key,
        set: { value, updatedAt: new Date() },
      });
  }
  
  // Coupon management
  async createCoupon(couponData: InsertCoupon): Promise<Coupon> {
    const [coupon] = await db.insert(coupons).values(couponData).returning();
    return coupon;
  }

  async getCoupons(eventId?: number): Promise<Coupon[]> {
    if (eventId) {
      return await db.select().from(coupons).where(eq(coupons.eventId, eventId));
    }
    return await db.select().from(coupons);
  }

  async getCoupon(id: number): Promise<Coupon | undefined> {
    const [coupon] = await db.select().from(coupons).where(eq(coupons.id, id));
    return coupon;
  }

  async getCouponByCode(code: string): Promise<Coupon | undefined> {
    const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code));
    return coupon;
  }

  async updateCoupon(id: number, couponData: Partial<Coupon>): Promise<Coupon | undefined> {
    const [updated] = await db
      .update(coupons)
      .set({ ...couponData, updatedAt: new Date() })
      .where(eq(coupons.id, id))
      .returning();
    return updated;
  }

  async deleteCoupon(id: number): Promise<boolean> {
    await db.delete(coupons).where(eq(coupons.id, id));
    return true;
  }

  async addExcludedStall(couponId: number, stallId: number): Promise<void> {
    await db.insert(couponExcludedStalls).values({ couponId, stallId });
  }

  async removeExcludedStall(couponId: number, stallId: number): Promise<void> {
    await db.delete(couponExcludedStalls)
      .where(and(
        eq(couponExcludedStalls.couponId, couponId),
        eq(couponExcludedStalls.stallId, stallId)
      ));
  }

  async getExcludedStalls(couponId: number): Promise<number[]> {
    const excluded = await db
      .select({ stallId: couponExcludedStalls.stallId })
      .from(couponExcludedStalls)
      .where(eq(couponExcludedStalls.couponId, couponId));
    
    return excluded.map(e => e.stallId);
  }

  async validateCoupon(code: string, productIds: number[]): Promise<{ 
    valid: boolean; 
    coupon?: Coupon; 
    applicableProductIds?: number[];
    message?: string 
  }> {
    const coupon = await this.getCouponByCode(code);
    
    if (!coupon) {
      return { valid: false, message: "Invalid coupon code" };
    }
    
    if (!coupon.isActive) {
      return { valid: false, message: "Coupon is not active" };
    }
    
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
      return { valid: false, message: "Coupon has expired" };
    }
    
    // Get all products with their event IDs
    const productsWithEvents = await Promise.all(
      productIds.map(async (productId) => {
        const eventId = await this.getEventIdByProductId(productId);
        return { productId, eventId };
      })
    );
    
    // Filter products that belong to the coupon's event
    const validProductIds = productsWithEvents
      .filter(product => product.eventId === coupon.eventId)
      .map(product => product.productId);
    
    if (validProductIds.length === 0) {
      return { 
        valid: false, 
        message: "Coupon is not valid for any products in your cart" 
      };
    }
    
    // Return successful validation with applicable product IDs
    return { 
      valid: true, 
      coupon,
      applicableProductIds: validProductIds,
      message: validProductIds.length < productIds.length ? 
        "Coupon applied to some products only" : undefined
    };
  }

// Product Feedback Methods
  async createProductFeedback(feedback: typeof product_feedback.$inferInsert): Promise<typeof product_feedback.$inferSelect> {
    // Verify the user has purchased the product
    const order = await db
      .select()
      .from(orderItems)
      .where(
        and(
          eq(orderItems.orderId, feedback.orderId),
          eq(orderItems.productId, feedback.productId)
        )
      );

    if (!order.length) {
      throw new Error("You can only provide feedback for products you have purchased");
    }

    // Check if feedback already exists
    const existingFeedback = await db
      .select()
      .from(product_feedback)
      .where(
        and(
          eq(product_feedback.productId, feedback.productId),
          eq(product_feedback.userId, feedback.userId),
          eq(product_feedback.orderId, feedback.orderId)
        )
      );

    if (existingFeedback.length) {
      throw new Error("You have already provided feedback for this product");
    }

    const [result] = await db
      .insert(product_feedback)
      .values(feedback)
      .returning();

    return result;
  }

  async getProductFeedback(productId: number): Promise<typeof product_feedback.$inferSelect[]> {
    const feedbackEnabled = await this.getSystemSetting("feedback_enabled");
    if (feedbackEnabled !== "true") {
      return [];
    }

    return await db
      .select()
      .from(product_feedback)
      .where(
        and(
          eq(product_feedback.productId, productId),
          eq(product_feedback.status, "approved")
        )
      )
      .orderBy(desc(product_feedback.createdAt));
  }

  async updateFeedbackStatus(feedbackId: number, status: "approved" | "rejected"): Promise<void> {
    await db
      .update(product_feedback)
      .set({ status, updatedAt: new Date() })
      .where(eq(product_feedback.id, feedbackId));
  }

  async getUserProductFeedback(userId: number, productId: number): Promise<typeof product_feedback.$inferSelect | null> {
    const feedback = await db
      .select()
      .from(product_feedback)
      .where(
        and(
          eq(product_feedback.userId, userId),
          eq(product_feedback.productId, productId)
        )
      );
    
    return feedback[0] ?? null;
  }

  async canUserProvideFeedback(userId: number, productId: number): Promise<boolean> {
    try {
      // First check if feedback is enabled
      const feedbackEnabled = await this.getSystemSetting("feedback_enabled");
      if (feedbackEnabled !== "true") {
        return false;
      }

      // Check if user has purchased the product and order is completed
      const orderResults = await db
        .select()
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(
          and(
            eq(orders.user_id, userId),
            eq(orderItems.productId, productId)
            // eq(orders.status, "completed")
          )
        );

      if (!orderResults.length) {
        return false;
      }

      // Check if user has already provided feedback
      const existingFeedback = await this.getUserProductFeedback(userId, productId);
      return !existingFeedback;
    } catch (error) {
      console.error('Error checking feedback eligibility:', error);
      return false;
    }
  }
}

export const storage = new DatabaseStorage();

