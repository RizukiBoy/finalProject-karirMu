import dotenv from "dotenv";
dotenv.config();


import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import bcrypt from "bcrypt"

const app = express();
app.use(cors());
app.use(express.json());

// =====================
// ENV
// =====================
const PORT = process.env.PORT || 5000;

// =====================
// MongoDB
// =====================
const client = new MongoClient(process.env.MONGO_URL);

  await client.connect();
  const db = client.db("karirmuUAS");
  const users = db.collection("users");
  const jobs = db.collection("jobs");
  const profiles = db.collection("user_profiles");

  console.log("MongoDB connected");

  app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});


// register
app.post("/api/auth/register", async (req, res) => {
  try {
    const { email, full_name, password } = req.body;

    if (!email || !full_name || !password) {
      return res.status(400).json({ message: "Email, nama, dan password wajib diisi" });
    }

    // // cek apakah email sudah terdaftar
    // const existing = await users.findOne({ email });
    // if (existing) {
    //   return res.status(409).json({ message: "Email sudah terdaftar" });
    // }

    // hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      email,
      full_name,
      password: hashedPassword,
      role: "user",       // default role
      is_active: true,    // langsung aktif untuk demo
      created_at: new Date(),
    };

    await users.insertOne(newUser);

    return res.status(201).json({
      message: "Registrasi berhasil",
      user: {
        email: newUser.email,
        full_name: newUser.full_name,
        role: newUser.role,
      },
    });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ message: "Server error" });
  }
});
// login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email dan password wajib diisi" });
    }

    const user = await users.findOne({ email });
    if (!user) return res.status(401).json({ message: "Email atau password salah" });

    if (!user.is_active) return res.status(403).json({ message: "Akun belum diaktivasi" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: "Email atau password salah" });

    return res.status(200).json({
      message: "Login berhasil",
      role: user.role,
      user: {
        email: user.email,
        full_name: user.full_name,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Server error" });
  }
});
// buat profile
app.post("/api/profile", async (req, res) => {
  try {
    const { email } = req.body; // identifikasi user dengan email
    const user = await users.findOne({ email });
    if (!user) return res.status(404).json({ message: "User tidak ditemukan" });

    const { headline, address, location, age, gender, whatsapp, about_me, photo } = req.body;

    const payload = {
      user_id: user._id,
      headline,
      address,
      location,
      age: age ? Number(age) : null,
      gender,
      whatsapp,
      about_me,
      photo: photo || null,
      updated_at: new Date(),
    };

    // upsert profile
    await profiles.updateOne(
      { user_id: user._id },
      { $set: payload, $setOnInsert: { created_at: new Date() } },
      { upsert: true }
    );

    return res.status(200).json({ message: "Profile berhasil disimpan", profile: payload });
    
  } catch (error) {
    console.error("Create profile error:", error);
    return res.status(500).json({ message: "Server error" });
  }
});

// get profile
app.get("/api/profile/:email", async (req, res) => {
  try {
    const { email } = req.params;

    const user = await users.findOne({ email });
    if (!user) return res.status(404).json({ message: "User tidak ditemukan" });

    const profile = await profiles.findOne({ user_id: user._id });
    if (!profile) return res.status(404).json({ message: "Profile belum dibuat" });

    return res.status(200).json(profile);
  } catch (error) {
    console.error("Get profile error:", error);
    return res.status(500).json({ message: "Server error" });
  }
});

// =====================
// ROUTES
// =====================

// GET /api/jobs
app.get("/api/jobs", async (req, res) => {
  try {
    const { search } = req.query;

    // Jika search kosong → kembalikan data kosong
    if (!search || search.trim() === "") {
      return res.status(200).json({
        page: 1,
        limit: 0,
        total: 0,
        total_pages: 0,
        data: [],
      });
    }

    const regex = new RegExp(search.trim(), "i");

    const filter = {
      status: true, // hanya job aktif
      $or: [
        { job_name: regex },
        { description: regex },
        { requirement: regex },
      ],
    };

    const data = await jobs.find(filter).toArray();

    return res.status(200).json({
      page: 1,
      limit: data.length,
      total: data.length,
      total_pages: 1,
      data,
    });
  } catch (err) {
    console.error("Gagal mengambil jobs:", err);
    res.status(500).json({ message: "Gagal mengambil data jobs" });
  }
});


// GET /api/jobs/:id
app.get("/api/jobs/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "ID tidak valid" });
    }

    const job = await jobs.findOne({ _id: new ObjectId(id) });

    if (!job) {
      return res.status(404).json({ message: "Job tidak ditemukan" });
    }

    res.json(job);
  } catch (err) {
    res.status(500).json({ message: "Gagal mengambil detail job" });
  }
});

// =====================
// SERVER
// =====================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
