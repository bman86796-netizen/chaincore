import { Router, type IRouter } from "express";
import adminRouter from "./admin.js";
import healthRouter from "./health.js";
import supportRouter from "./support.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(adminRouter);
router.use(supportRouter);

export default router;
