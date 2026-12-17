-- CreateIndex
CREATE UNIQUE INDEX `columns_board_id_position_key` ON `columns`(`board_id`, `position`);

-- CreateIndex
CREATE UNIQUE INDEX `tasks_column_id_position_key` ON `tasks`(`column_id`, `position`);

-- DropIndex
DROP INDEX `columns_board_id_idx` ON `columns`;

-- DropIndex
DROP INDEX `tasks_column_id_position_idx` ON `tasks`;
