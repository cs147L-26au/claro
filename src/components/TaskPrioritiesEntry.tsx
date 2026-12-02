import { router } from 'expo-router';
import { Button, Card } from './ui';

/** Drop-in entry point for the task team's detail screen. No task writes. */
export function TaskPrioritiesEntry({ taskId }: { taskId: string }) {
  return <Card>

    <Button secondary icon="priorities" label="Adjust priorities for this task" onPress={() => router.push({ pathname: '/task/[id]/priorities', params: { id: taskId } })} />
  </Card>;
}
