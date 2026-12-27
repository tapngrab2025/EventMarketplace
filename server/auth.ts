import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import express, { Express } from "express";
import type { Request, Response, NextFunction } from "express";
import session from "express-session";
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";
import { storage } from "./storage";
import { User as SelectUser } from "@shared/schema";
import multer from "multer";
import path from "path";
import fs from 'fs';
import jwt from "jsonwebtoken";

declare global {
  namespace Express {
    interface User extends SelectUser { }
  }
}

const scryptAsync = promisify(scrypt);

// JWTs for the vendor mobile API. Uses JWT_SECRET, or SESSION_SECRET when that is not set;
// there is deliberately no hard-coded fallback, since anyone could forge tokens with a known one.
function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.SESSION_SECRET;
  if (!secret) throw new Error("JWT_SECRET or SESSION_SECRET must be set");
  return secret;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = await scryptAsync(password, salt, 64) as Buffer;
  return salt + ":" + derivedKey.toString("hex"); // Using : as separator
}

export async function comparePasswords(supplied: string, stored: string): Promise<boolean> {
  const [salt, hashedPassword] = stored.split(":"); // Match the separator used in hashPassword
  const derivedKey = await scryptAsync(supplied, salt, 64) as Buffer;
  return hashedPassword === derivedKey.toString("hex"); // Compare hex strings instead of buffers
}

// Remove the duplicate comparePasswords function below

export const localStrategy = new LocalStrategy(async (username, password, done) => {
  try {
    const user = await storage.getUserByUsername(username);
    if (!user) {
      return done(null, false, { message: "Invalid username or password" });
    }

    const isValid = await comparePasswords(password, user.password);
    if (!isValid) {
      return done(null, false, { message: "Invalid username or password" });
    }

    return done(null, user);
  } catch (error) {
    return done(error);
  }
});

// Remove the duplicate comparePasswords function here

export function setupAuth(app: Express) {
  if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set");
  }

  const sessionSettings: session.SessionOptions = {
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    cookie: {
      secure: process.env.COOKIE_SECURE === "true",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  };

  app.set("trust proxy", 1);
  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user || !(await comparePasswords(password, user.password))) {
          return done(null, false);
        }
        if (user.status === "inactive") {
          return done(null, false, { message: "Account is inactive" });
        }
        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }),
  );

  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      if (!user) {
        return done(null, false);
      }
      done(null, user);
    } catch (err) {
      done(err);
    }
  });

  app.get("/api/check-email", async (req, res) => {
    // Email should be in query params for GET request
    const email = req.query.email as string;
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }
    const existingUser = await storage.getUserByUserEmail(email);
    if (existingUser) {
      return res.status(200).json({ exists: true });
    }
    return res.status(200).json({ exists: false });
  });

  app.post("/api/register", async (req, res, next) => {
    const cartToken = req.body['X-Cart-Token'] as any;
    try {
      const existingUser = await storage.getUserByUsername(req.body.username);
      if (existingUser) {
        return res.status(400).json({ message: "User name exists" });
      }
  
      // Only extract essential user data and phone number
      const { username, password, email, phoneNumber } = req.body;
      
      // Create the user with minimal data
      const user = await storage.createUser({
        username,
        email,
        password: await hashPassword(password),
        role: "customer", // Default role
      });
  
      // Create minimal profile with phone number
      if (user && user.id) {
        await storage.createOrUpdateProfile(user.id, {
          userId: user.id,
          gender: "not_to_disclose", // Default gender
          phoneNumber: phoneNumber || "", // Include phone number
          // Remove the incorrect default date
        });
      }
      // If there's a cart token, merge the anonymous cart with the user's cart
      if (cartToken) {
        await storage.mergeAnonymousCart(user.id, cartToken);
      }
      req.login(user, (err) => {
        if (err) return next(err);
        res.status(201).json(user);
      });
    } catch (err) {
      next(err);
    }
});

  app.post("/api/login", (req, res, next) => {
    const cartToken = req.body['X-Cart-Token'] as any;
    passport.authenticate("local", async (err, user, info) => {
      if (err) return next(err);
      if (!user) {
        return res.status(401).json({
          message: info?.message || "Invalid credentials" 
        });
      }
      
      try {
        // If there's a cart token, merge the anonymous cart with the user's cart
        if (cartToken) {
          await storage.mergeAnonymousCart(user.id, cartToken);
        }
        
        req.login(user, (err) => {
          if (err) return next(err);
          res.json(user);
        });
      } catch (err) {
        next(err);
      }
    })(req, res, next);
  });

  // Helper to sign JWTs for API authentication (does not change existing session-based login)
  function signToken(user: SelectUser): string {
    return jwt.sign({ id: user.id, role: user.role }, getJwtSecret(), { expiresIn: "24h" });
  }

  // Issue a JWT on successful credential authentication without creating a session
  app.post("/api/login-token", (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate("local", async (err, user, info) => {
      if (err) return next(err);
      if (!user) {
        return res.status(401).json({ message: info?.message || "Invalid credentials" });
      }
      try {
        const token = signToken(user);
        // Return token and minimal user info; front-end may ignore token if unused
        res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
      } catch (error) {
        next(error);
      }
    })(req, res, next);
  });

  // Generate a JWT for the currently authenticated session user
  app.post("/api/token", async (req: Request, res: Response) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    res.json({ token: signToken(req.user) });
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) {
        return res.status(500).json({ message: "Logout failed" });
      }
      req.session.destroy((err) => {
        if (err) {
          return res.status(500).json({ message: "Session destruction failed" });
        }
        res.clearCookie('connect.sid'); // Clear the session cookie
        return res.status(200).json({ message: "Logged out successfully" });
      });
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    res.json(req.user);
  });

  app.get("/api/user/profile", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    try {
      const [userProfile] = await storage.getUserProfile(req.user.id);
      res.json(userProfile || null);
    } catch (err) {
      res.status(500).json({ message: "Failed to fetch user data" });
    }
  });

  //Need to update profile logic
  app.put("/api/user/profile", async (req, res, next) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    try {

      const [updatedUser, updatedProfile] = await storage.updateUser(req.user.id, {
        username: req.body.username,
        // name: req.body.name,
        email: req.body.email
      }, {
        bio: req.body.bio,
        dob: req.body.dob,
        gender: req.body.gender,
        imageUrl: req.body.imageUrl,
        address: req.body.address,
        city: req.body.city,
        country: req.body.country,
        postalCode: req.body.postalCode,
        phoneNumber: req.body.phoneNumber,
        socialMedia: req.body.socialMedia,
        occupation: req.body.occupation,
      });

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ user: updatedUser, profile: updatedProfile });
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/users", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(401);
    const users = await storage.getUsers(req.user.id);
    res.json(users);
  });

  app.patch("/api/users/:id/role", async (req, res, next) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") return res.sendStatus(401);
    const id = parseInt(req.params.id);
    const roles = ["admin", "vendor", "customer", "organizer"] as const;
    const role = req.body.role as (typeof roles)[number];
    if (isNaN(id) || !roles.includes(role)) {
      return res.status(400).json({ message: "Invalid user ID or role" });
    }
    try {
      const user = await storage.updateUseRole(id, role);
      if (!user) return res.sendStatus(404);
      res.json(user);
    } catch (err) {
      next(err);
    }
  });

  app.patch("/api/users/:id/status", async (req, res) => {
    if (!req.isAuthenticated() || req.user.role !== "admin") {
      return res.sendStatus(401);
    }
    const user = await storage.updateUserStatus(
      parseInt(req.params.id),
      req.body.status as "active" | "inactive"
    );
    if (!user) return res.sendStatus(404);
    res.json(user);
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB limit
    },
    fileFilter: (_req, file, cb) => {
      // Accept images only
      if (!file.originalname.match(/\.(jpg|jpeg|png|gif)$/)) {
        return cb(new Error("Only image files (jpg, jpeg, png, gif) are allowed!"));
      }
      cb(null, true);
    },
  });

  // Error handling middleware for multer
  function uploadErrorHandler(err: any, _req: any, res: any, _next: any) {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ message: "File too large! Maximum size is 5MB." });
      }
      return res.status(400).json({ message: err.message });
    } else if (err) {
      return res.status(400).json({ message: err.message });
    }
  }

  app.post("/api/upload", upload.single('file'), (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const file_location = req.body.file_location || '';
      const uploadPath = path.join(process.env.FILE_UPLOADER_PATH || '', file_location);

      // Ensure directory exists
      if (!fs.existsSync(uploadPath)) {
        fs.mkdirSync(uploadPath, { recursive: true });
      }

      // Define the final file path
      const filename = (Date.now() + '-' + Math.round(Math.random() * 1E9)) + path.extname(file.originalname);
      const filePath = path.join(uploadPath, `${filename}`);
      const fileURLPath = path.join(process.env.SERVER_UPLOAD_PATH || '', `/${file_location}/`, `${filename}`);

      // Write the file from memory to disk
      fs.writeFileSync(filePath, file.buffer);

      res.json({ message: "File uploaded successfully!", url: fileURLPath });
    } catch (error) {
      res.status(500).json({ message: "File upload failed", details: (error as Error).message });
    }
  }, uploadErrorHandler);

  // Update static file serving
  app.use(`${process.env.SERVER_UPLOAD_PATH}`, express.static(`${process.env.FILE_UPLOADER_PATH}`));
  // Example
  // FILE_UPLOADER_PATH="e:/xampp8-0/htdocs/EventMarketplace/client/.next/server/uploads"
  // SERVER_UPLOAD_PATH="/_next/server/uploads/"
}

// Middleware: validate either existing session or Bearer JWT token
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.isAuthenticated && req.isAuthenticated()) {
      return next();
    }
    const header = req.headers["authorization"];
    if (!header || Array.isArray(header)) {
      return res.sendStatus(401);
    }
    const match = (header as string).match(/^Bearer\s+(.+)$/i);
    const token = match?.[1];
    if (!token) return res.sendStatus(401);
    const decoded = jwt.verify(token, getJwtSecret()) as { id: number; role: string };
    const user = await storage.getUser(decoded.id);
    // Deactivated accounts lose API access even if they still hold a valid token.
    if (!user || user.status === "inactive") return res.sendStatus(401);
    (req as any).user = user as SelectUser;
    return next();
  } catch (err) {
    return res.sendStatus(401);
  }
}