import { Router } from "express";
import { register, login } from "../controllers/authController.js";
import { requireAuth, requireEditor } from "../middlewares/auth.js";
import { loginLimiter } from "../middlewares/rateLimit.js";

const router: Router = Router();

router.post("/cadastro", requireAuth, requireEditor, register);
router.post("/login", loginLimiter, login);


export default router;
