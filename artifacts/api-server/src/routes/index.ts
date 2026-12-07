import { Router, type IRouter } from "express";
import healthRouter from "./health";
import storageRouter from "./storage";
import publicRouter from "./public";
import donationsRouter from "./donations";
import liveRouter from "./live";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(storageRouter);
router.use(publicRouter);
router.use(donationsRouter);
router.use(liveRouter);
router.use(adminRouter);

export default router;
