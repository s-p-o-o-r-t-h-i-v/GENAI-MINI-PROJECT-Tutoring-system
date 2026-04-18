import numpy as np
import os


class QAgent:
    def __init__(self, states=3, actions=3):
        """
        states:
        0 -> low score
        1 -> medium score
        2 -> high score

        actions:
        0 -> easy
        1 -> medium
        2 -> hard
        """
        self.states = states
        self.actions = actions
        self.alpha = 0.1
        self.gamma = 0.9
        self.epsilon = 0.1

        os.makedirs("models/rl", exist_ok=True)

        if os.path.exists("models/rl/q_table.npy"):
            self.q_table = np.load("models/rl/q_table.npy")
        else:
            self.q_table = np.zeros((states, actions))

    def choose_action(self, state):
        if np.random.rand() < self.epsilon:
            return np.random.randint(self.actions)
        return np.argmax(self.q_table[state])

    def update(self, state, action, reward, next_state):
        best_next = np.max(self.q_table[next_state])
        self.q_table[state, action] += self.alpha * (
            reward + self.gamma * best_next - self.q_table[state, action]
        )
        np.save("models/rl/q_table.npy", self.q_table)

    def get_difficulty(self, score, total=5):
        if score >= 4:
            return "hard"
        elif score <= 2:
            return "easy"
        return "medium"