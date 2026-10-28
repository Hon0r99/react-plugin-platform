-- CreateTable
CREATE TABLE "PluginInstallation" (
    "pluginId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PluginInstallation_pkey" PRIMARY KEY ("pluginId")
);

-- CreateTable
CREATE TABLE "PluginSetting" (
    "pluginId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "userId" TEXT,
    "values" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PluginSetting_pkey" PRIMARY KEY ("pluginId","scope")
);

-- CreateTable
CREATE TABLE "_PluginInstallationToRole" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_PluginInstallationToRole_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "PluginSetting_userId_idx" ON "PluginSetting"("userId");

-- CreateIndex
CREATE INDEX "_PluginInstallationToRole_B_index" ON "_PluginInstallationToRole"("B");

-- AddForeignKey
ALTER TABLE "PluginSetting" ADD CONSTRAINT "PluginSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PluginInstallationToRole" ADD CONSTRAINT "_PluginInstallationToRole_A_fkey" FOREIGN KEY ("A") REFERENCES "PluginInstallation"("pluginId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PluginInstallationToRole" ADD CONSTRAINT "_PluginInstallationToRole_B_fkey" FOREIGN KEY ("B") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;
